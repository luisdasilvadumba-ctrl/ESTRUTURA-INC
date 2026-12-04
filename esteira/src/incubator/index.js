/**
 * Ponto de entrada da incubadora: liga dados, cena 3D e interface HTML.
 *
 *   const incubadora = await mountIncubator(elemento, { repository });
 *   incubadora.open({ type: 'project', id: 'IB-2026-001' });
 *   incubadora.pause(); incubadora.refresh(); incubadora.dispose();
 */
import { createProjectRepository } from './data/repository.js?v=7';
import { STAGES, getStage } from './data/incubation-stages.js?v=7';
import { button, el } from './ui/dom.js?v=7';
import { createPanel } from './ui/Panel.js?v=7';
import { createTooltip } from './ui/ProjectTooltip.js?v=7';
import { createStationLabels } from './ui/StationLabels.js?v=7';
import { createToolbar } from './ui/Toolbar.js?v=7';
import { createInteriorView } from './ui/InteriorView.js?v=7';
import { renderProjectDetails } from './ui/ProjectDetailsPanel.js?v=7';
import { renderProjectIndex, renderStationPanel } from './ui/StationPanel.js?v=7';

const NARROW = 760;
const TOOLBAR_SPACE = 68;

function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

function loadStyles() {
  const href = new URL('./ui/incubator.css?v=7', import.meta.url).href;
  let link = document.querySelector(`link[href="${href}"]`);
  if (link?.sheet) return Promise.resolve();
  if (!link) {
    link = el('link', { rel: 'stylesheet', href });
    document.head.append(link);
  }
  return new Promise((resolve) => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
}

const sameView = (a, b) => a?.type === b?.type && a?.id === b?.id;

/**
 * @param {HTMLElement} container  elemento com largura e altura definidas
 * @param {object} options
 *   repository            origem dos dados (predefinição: demonstração)
 *   quality               'auto' | 'high' | 'low'
 *   speed                 multiplicador da velocidade (predefinição 1)
 *   forceFallback         mostra a vista sem WebGL
 *   respectReducedMotion  começa parada com "reduzir movimento"
 *   onVisitChange         (id|null) => void, ao entrar ou sair do interior de uma estação
 */
export async function mountIncubator(container, options = {}) {
  const {
    repository = createProjectRepository(),
    quality = 'auto',
    speed = 1,
    forceFallback = false,
    respectReducedMotion = true,
    onVisitChange,
  } = options;

  await loadStyles();
  const root = el('div', { class: 'inc-root' });
  container.append(root);
  const stage = el('div', { class: 'inc-stage' });
  const notice = el('div', { class: 'inc-notice', role: 'status' });
  root.append(stage, notice);

  let scene = null;
  let disposed = false;
  let selection = null; // { type: 'project' | 'station' | 'list', id }
  let history = [];
  let pinned = null; // fase com destaque fixo
  let preview = null; // alvo escolhido ao toque, ainda sem painel
  let labelHover = null;
  const point = {};
  let counts = new Map();
  const stationTargets = new Map(STAGES.map(({ id }) => [id, { target: { type: 'station', id }, point: {} }]));

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------------- Interface ---------------- */

  const panel = createPanel(root, { onClose: () => close(), onBack: () => back() });
  const tooltip = createTooltip(root);
  const labels = createStationLabels(root, {
    onSelect: (id) => visit(id),
    onHover: (id) => {
      labelHover = id;
      scene?.setHover(id ? { type: 'station', id } : null);
      if (id) tooltip.hide();
      labels.setActive(id);
    },
  });
  const toolbar = createToolbar(root, {
    togglePlay: () => setPlaying(!scene?.playing),
    rotate: (direction) => scene?.rig.rotate(direction * 0.22, 0),
    zoom: (factor) => scene?.rig.zoom(factor),
    reset: () => scene?.rig.reset(),
    openList: () => open({ type: 'list' }),
    clearHighlight: () => {
      pinned = null;
      syncSelection();
    },
  });

  let visitor = null; // elemento que recebe o foco ao sair
  let projectsAfter = null; // fase cujo painel abre depois de sair
  const interior = createInteriorView(root, {
    onExit: () => scene?.leaveStation(),
    onTopic: (index) => scene?.visit?.interior.setView(index),
    onStage: (id) => scene?.enterStation(id),
    onProjects: (id) => {
      projectsAfter = id;
      scene?.leaveStation();
    },
    onPointer: (x, y) => scene?.rig.setPointer(x, y),
  });

  /** Entra numa estação; sem cena 3D mostra o painel com os projetos. */
  function visit(id) {
    if (!scene) {
      open({ type: 'station', id });
      return;
    }
    if (scene.visit) return;
    close();
    visitor = document.activeElement;
    labelHover = null;
    scene.setHover(null);
    scene.enterStation(id);
  }

  function onVisit(phase, id) {
    if (phase === 'flying') {
      root.classList.add('is-visiting');
      onVisitChange?.(id);
    } else if (phase === 'inside') {
      interior.show(id);
    } else if (phase === 'leaving') {
      interior.hide();
    } else {
      root.classList.remove('is-visiting');
      onVisitChange?.(null);
      if (visitor?.isConnected) visitor.focus({ preventScroll: true });
      labelHover = null;
      scene.setHover(null);
      if (projectsAfter) open({ type: 'station', id: projectsAfter });
      projectsAfter = null;
    }
  }

  const bounds = () => {
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (!panel.isOpen) return { width, height };
    return width >= NARROW
      ? { width: width - panel.element.offsetWidth - 12, height }
      : { width, height: height - panel.element.offsetHeight };
  };

  const stationState = (id) => {
    if (scene?.isProcessing(id)) return 'processing';
    return counts.get(id) ? 'active' : 'idle';
  };

  function describe(target) {
    if (target.type === 'project') {
      const project = repository.getById(target.id);
      return project && { type: 'project', project };
    }
    return {
      type: 'station',
      stage: target.id,
      count: repository.getByStage(target.id).length,
      state: stationState(target.id),
    };
  }

  function showTooltip(target, { actionable = false } = {}) {
    const data = target && describe(target);
    // não repete o que o painel aberto já mostra
    if (!data || sameView(selection, target)) {
      tooltip.hide();
      return;
    }
    tooltip.show(target, data, actionable ? { onDetails: () => open(target) } : {});
    placeOverlay();
  }

  function stationPoint(id) {
    const entry = stationTargets.get(id);
    return scene.getScreenPosition(entry.target, entry.point);
  }

  /** Reposiciona etiquetas e tooltip depois de cada imagem desenhada. */
  function placeOverlay() {
    if (!scene) return;
    const area = bounds();
    for (let i = 0; i < STAGES.length; i++) {
      const { id } = STAGES[i];
      labels.update(id, counts.get(id) ?? 0, stationState(id));
    }
    labels.place(stationPoint, area);
    if (tooltip.target) tooltip.place(scene.getScreenPosition(tooltip.target, point), area);
    const live = panel.element.querySelector('[data-live]');
    if (live) {
      const status = stationState(live.dataset.live);
      if (live.dataset.state !== status) {
        live.dataset.state = status;
        live.textContent = { processing: 'A processar', active: 'Operacional', idle: 'Sem projetos' }[status];
      }
    }
  }

  /* ---------------- Seleção ---------------- */

  function view() {
    if (!selection) return null;
    if (selection.type === 'project') {
      const project = repository.getById(selection.id);
      return project && renderProjectDetails(project);
    }
    if (selection.type === 'station') {
      const info = getStage(selection.id);
      return info && renderStationPanel(info, {
        projects: repository.getByStage(info.id),
        state: stationState(info.id),
        pinned: pinned === info.id,
        canHighlight: Boolean(scene),
        onSelectProject: (id) => open({ type: 'project', id }, { push: true }),
        onTogglePin: () => {
          pinned = pinned === info.id ? null : info.id;
          syncSelection();
        },
      });
    }
    return renderProjectIndex({
      projectsByStage: repository.getByStage,
      onSelectProject: (id) => open({ type: 'project', id }, { push: true }),
      onSelectStage: (id) => open({ type: 'station', id }, { push: true }),
    });
  }

  function shiftCamera() {
    if (!scene) return;
    const width = root.clientWidth;
    if (!panel.isOpen) scene.rig.setViewShift(0, 0, 1);
    else if (width >= NARROW) {
      const taken = panel.element.offsetWidth;
      scene.rig.setViewShift(taken / 2, 0, Math.max(0.7, 1 - (taken / width) * 0.8));
    } else {
      // a folha ocupa a parte de baixo: a cena encolhe e sobe para o espaço livre
      scene.rig.setViewShift(0, panel.element.offsetHeight / 2, 0.72);
    }
  }

  /** Leva a seleção atual ao painel, à cena e à barra. */
  function syncSelection() {
    const content = view();
    if (selection && !content) {
      selection = null; // o projeto deixou de existir
      history = [];
    }
    if (content) {
      const key = `${selection.type}:${selection.id ?? ''}`;
      const focused = panel.element.contains(document.activeElement) ? document.activeElement.textContent : null;
      panel.show(content, { key, canGoBack: history.length > 0 });
      if (focused) {
        // devolve o foco ao controlo equivalente depois de redesenhar
        [...panel.element.querySelectorAll('button')].find((b) => b.textContent === focused)?.focus({ preventScroll: true });
      }
    } else if (!scene) {
      selection = { type: 'list' };
      syncSelection();
      return;
    } else {
      panel.hide();
    }
    root.classList.toggle('has-panel', panel.isOpen);
    scene?.setSelection(selection && selection.type !== 'list' ? selection : null);
    scene?.setHighlight(selection?.type === 'station' ? selection.id : pinned);
    toolbar.setHighlight(pinned);
    shiftCamera();
    placeOverlay();
  }

  /** @param {{type:'project'|'station'|'list', id?:string}} target */
  function open(target, { push = false } = {}) {
    history = push && selection ? [...history, selection] : [];
    selection = { type: target.type, id: target.id };
    preview = null;
    tooltip.hide();
    if (!labelHover) scene?.setHover(null);
    syncSelection();
  }

  function back() {
    selection = history.pop() ?? null;
    syncSelection();
  }

  function close() {
    preview = null;
    tooltip.hide();
    scene?.setHover(null);
    if (!selection) return;
    selection = null;
    history = [];
    syncSelection();
  }

  /* ---------------- Cena ---------------- */

  function setPlaying(playing) {
    if (!scene) return;
    if (playing) scene.play();
    else scene.pause();
    toolbar.setPlaying(playing);
  }

  function onHover(target) {
    if (preview && !target) return;
    preview = null;
    scene.setHover(target);
    if (target) showTooltip(target);
    else tooltip.hide();
  }

  function onActivate(target, pointerType) {
    if (!target) {
      close();
      return;
    }
    if (target.type === 'station') {
      visit(target.id);
      return;
    }
    if (pointerType !== 'touch' || sameView(preview, target)) {
      open(target);
      return;
    }
    // Primeiro toque: faz de “hover”; o segundo (ou o botão) abre o painel
    close();
    preview = target;
    scene.setHover(target);
    showTooltip(target, { actionable: true });
  }

  const onKey = (event) => {
    if (event.key === 'Escape' && scene?.visit) {
      scene.leaveStation();
      return;
    }
    if (event.key === 'Escape') {
      if (selection && !(selection.type === 'list' && !scene)) close();
      else if (preview || tooltip.target) close();
      return;
    }
    if (!scene || event.target !== scene.renderer.domElement) return;
    const actions = {
      ArrowLeft: () => scene.rig.rotate(-0.16, 0),
      ArrowRight: () => scene.rig.rotate(0.16, 0),
      ArrowUp: () => scene.rig.rotate(0, -0.1),
      ArrowDown: () => scene.rig.rotate(0, 0.1),
      '+': () => scene.rig.zoom(1 / 1.22),
      '=': () => scene.rig.zoom(1 / 1.22),
      '-': () => scene.rig.zoom(1.22),
      0: () => scene.rig.reset(),
      ' ': () => setPlaying(!scene.playing),
    };
    if (actions[event.key]) {
      event.preventDefault();
      actions[event.key]();
    }
  };
  document.addEventListener('keydown', onKey);

  // clique fora do componente também fecha o painel
  const onOutside = (event) => {
    if (!root.contains(event.target) && scene) close();
  };
  document.addEventListener('pointerdown', onOutside);

  const onMotion = () => {
    if (!scene || !respectReducedMotion) return;
    scene.rig.reducedMotion = motion.matches;
    scene.rig.controls.enableDamping = !motion.matches;
    scene.reducedMotion = motion.matches;
    if (motion.matches) setPlaying(false);
  };
  motion.addEventListener('change', onMotion);

  function useFallback(reason) {
    scene?.dispose();
    scene = null;
    root.classList.add('is-fallback');
    tooltip.hide();
    notice.textContent = reason;
    selection ??= { type: 'list' };
    syncSelection();
  }

  if (forceFallback || !hasWebGL2()) {
    root.classList.add('is-fallback');
    notice.textContent = 'A vista 3D não está disponível neste dispositivo. Os projetos continuam acessíveis na lista.';
  } else {
    notice.textContent = 'A preparar a cena…';
    try {
      const { IncubatorScene } = await import('./IncubatorScene.js?v=7');
      scene = new IncubatorScene(stage, {
        quality,
        speed,
        reducedMotion: respectReducedMotion && motion.matches,
        bottomInset: TOOLBAR_SPACE,
        onHover,
        onActivate,
        onRender: placeOverlay,
        onVisit,
        onVeil: interior.setVeil,
        onContextLost: () => {
          root.classList.add('is-lost');
          notice.textContent = 'A vista 3D foi interrompida pelo sistema. A tentar recuperar…';
          open({ type: 'list' });
        },
        onContextRestored: () => {
          root.classList.remove('is-lost');
          notice.textContent = '';
        },
      });
      notice.textContent = '';
      toolbar.setPlaying(scene.playing);
    } catch (error) {
      console.error('[incubadora] não foi possível iniciar a cena 3D', error);
      useFallback('Não foi possível iniciar a vista 3D. Os projetos continuam acessíveis na lista.');
    }
  }

  /* ---------------- Dados ---------------- */

  const unsubscribe = repository.subscribe((projects) => {
    counts = new Map(STAGES.map(({ id }) => [id, repository.getByStage(id).length]));
    scene?.setProjects(projects);
    preview = null;
    tooltip.hide();
    syncSelection();
  });

  async function refresh() {
    try {
      await repository.load();
      root.querySelector('.inc-error')?.remove();
    } catch (error) {
      console.error('[incubadora] falha ao carregar os projetos', error);
      if (root.querySelector('.inc-error')) return;
      root.append(el('div', { class: 'inc-error', role: 'alert' },
        el('span', { text: 'Não foi possível carregar os projetos.' }),
        button({ class: 'inc-button', text: 'Tentar novamente', onClick: refresh }),
      ));
    }
  }

  const resizeObserver = new ResizeObserver(() => {
    root.classList.toggle('is-narrow', root.clientWidth < NARROW);
    shiftCamera();
    placeOverlay();
  });
  resizeObserver.observe(root);
  root.classList.toggle('is-narrow', root.clientWidth < NARROW);

  await refresh();

  return {
    get isFallback() { return !scene; },
    /** exposto para diagnóstico e testes */
    get scene() { return scene; },
    repository,
    open,
    close,
    play: () => setPlaying(true),
    pause: () => setPlaying(false),
    setSpeed(value) { if (scene && value >= 0) scene.speed = value; },
    highlight(id) {
      pinned = getStage(id) ? id : null;
      syncSelection();
    },
    resetView: () => scene?.rig.reset(),
    /** entra no interior de uma estação, ou sai dele */
    enter: visit,
    leave: () => scene?.leaveStation(),
    /** percurso de câmara por estações, de 0 a 1 (ver IncubatorScene.tour) */
    tour: (t) => scene?.tour(t) ?? null,
    refresh,
    getStats: () => scene?.getStats() ?? null,
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      resizeObserver.disconnect();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside);
      motion.removeEventListener('change', onMotion);
      scene?.dispose();
      root.remove();
    },
  };
}
