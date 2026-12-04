/**
 * Cena da incubadora: composição, ciclo de vida, ligação entre simulação,
 * caixas, estações, câmara e interação. Não conhece o HTML dos painéis: fala
 * com a interface através de callbacks e de uma pequena API pública.
 */
import * as THREE from 'three';
import { BELT, BOX, CAMERA, LAYOUT, MOTION, QUALITY, STATION } from './config.js?v=7';
import { STAGES } from './data/incubation-stages.js?v=7';
import { createIncubatorMaterials } from './materials.js?v=7';
import { createConveyorSystem, createPaths, insideStation } from './ConveyorSystem.js?v=7';
import { createStation, mergeStaticParts } from './ConveyorStation.js?v=7';
import { createBoxAssets, createProjectBox } from './ProjectBox.js?v=7';
import { createInteriorEnvironment, createLighting } from './LightingSetup.js?v=7';
import { CameraRig } from './CameraRig.js?v=7';
import { createInteraction, sameTarget } from './interaction.js?v=7';
import { createSimulation } from './simulation.js?v=7';
import { createStationInterior } from './StationInterior.js?v=7';

function detectQuality() {
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const weak = (navigator.hardwareConcurrency || 8) <= 4;
  return small || weak ? 'low' : 'high';
}

/** Intervalo do desvio em que as caixas ficam fora das estações. */
function holdRange(path) {
  let from = null;
  let to = 0;
  for (let s = 0; s <= path.length; s += 0.02) {
    if (path.sample(s).z < LAYOUT.hold.minZ) continue;
    from ??= s;
    to = s;
  }
  return { from: from ?? 0, to };
}

export class IncubatorScene {
  constructor(container, options = {}) {
    const {
      quality = 'auto', speed = 1, reducedMotion = false, bottomInset = 0,
      onHover, onActivate, onRender, onVisit, onVeil, onContextLost, onContextRestored,
    } = options;
    this.container = container;
    this.quality = QUALITY[quality === 'auto' ? detectQuality() : quality] ?? QUALITY.high;
    this.speed = speed;
    this.bottomInset = bottomInset;
    this.callbacks = { onHover, onActivate, onRender, onVisit, onVeil };

    // tela transparente: o branco do fundo vem do CSS e não passa pelo tone mapping
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer = renderer;
    const canvas = renderer.domElement;
    try {
      this.build(canvas, reducedMotion, { onContextLost, onContextRestored });
    } catch (error) {
      renderer.dispose();
      canvas.remove();
      throw error;
    }
  }

  build(canvas, reducedMotion, { onContextLost, onContextRestored }) {
    const { renderer, container } = this;
    renderer.setClearColor(0xffffff, 0);
    // sem mapeamento de tons: as cores da marca saem exatas (os interiores usam o seu próprio)
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // só a estrutura, imóvel, projeta sombras
    renderer.shadowMap.needsUpdate = true;
    renderer.info.autoReset = false;

    canvas.className = 'inc-canvas';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', 'Esteira 3D da incubadora. Setas rodam a vista, mais e menos aproximam. '
      + 'Os projetos e as fases também estão na lista de projetos.');
    container.prepend(canvas);

    const scene = new THREE.Scene();
    this.scene = scene;
    this.materials = createIncubatorMaterials();
    this.paths = createPaths();
    this.conveyor = createConveyorSystem(this.paths, this.materials, this.quality);
    scene.add(this.conveyor.group);

    this.stations = new Map(LAYOUT.stations.map((config) => {
      const stage = STAGES.find((item) => item.id === config.stage);
      const station = createStation(config, stage, this.materials);
      scene.add(station.group);
      return [config.stage, station];
    }));
    const structures = mergeStaticParts([...this.stations.values()], this.materials);
    scene.add(structures);

    this.lighting = createLighting(scene, renderer, this.quality);

    const { circuit } = this.paths;
    this.simulation = createSimulation({
      ...MOTION,
      length: circuit.length,
      stops: LAYOUT.stations.map((config) => ({ stage: config.stage, s: circuit.closest(...config.stop) })),
    });
    this.holdRange = holdRange(this.paths.hold);
    this.sample = {};

    this.boxAssets = createBoxAssets();
    this.boxes = new Map();
    this.projects = [];
    this.volumes = [];
    this.touchPoints = [];

    this.reducedMotion = reducedMotion;
    this.playing = !reducedMotion;
    this.time = 0;
    this.hovered = null;
    this.selected = null;
    this.highlight = null;
    this.dirty = true;
    this.visible = true;
    this.disposed = false;
    this.lastTick = null;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio);
    this.frameStats = { fps: 0, elapsed: 0, frames: 0, slow: 0 };

    this.rig = new CameraRig(canvas, { reducedMotion, onChange: () => { this.dirty = true; } });
    this.camera = this.rig.camera;

    this.interaction = createInteraction({
      element: canvas,
      camera: this.camera,
      getVolumes: () => this.volumes,
      getPoints: () => this.getTouchPoints(),
      onHover: (target) => this.callbacks.onHover?.(target),
      onActivate: (target, pointerType) => this.callbacks.onActivate?.(target, pointerType),
      onPointer: (x, y) => this.rig.setPointer(x, y),
    });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.intersectionObserver = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1].isIntersecting;
      this.syncLoop();
    });
    this.intersectionObserver.observe(container);
    this.onVisibility = () => this.syncLoop();
    document.addEventListener('visibilitychange', this.onVisibility);

    this.onLost = (event) => {
      event.preventDefault();
      renderer.setAnimationLoop(null);
      onContextLost?.();
    };
    this.onRestored = () => {
      renderer.shadowMap.needsUpdate = true;
      this.dirty = true;
      this.syncLoop();
      onContextRestored?.();
    };
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);

    this.interiors = new Map();
    this.visit = null;
    this.flyCamera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.05, 220);

    this.tick = this.tick.bind(this);
    this.resize();
    this.syncLoop();
  }

  /* ---------------- Dados ---------------- */

  /** @param {import('./types').Project[]} projects */
  setProjects(projects) {
    this.projects = projects;
    const ids = new Set(projects.map((p) => p.id));
    for (const [id, box] of this.boxes) {
      if (ids.has(id)) continue;
      this.scene.remove(box.group);
      box.dispose();
      this.boxes.delete(id);
    }
    for (const project of projects) {
      const existing = this.boxes.get(project.id);
      if (existing) {
        existing.setProject(project);
      } else {
        const box = createProjectBox(project, this.boxAssets, this.materials);
        this.boxes.set(project.id, box);
        this.scene.add(box.group);
      }
    }
    this.simulation.sync(projects);
    for (const station of this.stations.values()) {
      station.setState({ count: projects.filter((p) => p.stage === station.id).length });
    }
    this.arrangeBoxes();
    this.applyFlags();
    this.rebuildVolumes();
    this.conveyor.update(this.time, this.obstacles());
    this.dirty = true;
    this.renderFrame();
  }

  placeBox(box, path, s) {
    const p = path.sample(s, this.sample);
    const heading = Math.atan2(-p.tz, p.tx);
    box.group.position.set(p.x, BELT.height + 0.004, p.z);
    box.group.rotation.y = heading; // alinhada com a trajetória
    box.top.rotation.y = -heading; // o número mantém-se legível
  }

  /** Caixas que circulam: chamado em cada frame. */
  moveLine() {
    const { simulation } = this;
    const line = simulation.line();
    for (let i = 0; i < line.length; i++) {
      const item = simulation.get(line[i]);
      const box = this.boxes.get(item.id);
      this.placeBox(box, this.paths.circuit, item.s);
      box.setProcessing(item.state === 'processing');
    }
  }

  /** Depois de sincronizar os dados: quem se vê e onde aguardam os parados. */
  arrangeBoxes() {
    const visible = new Set(this.simulation.line());
    // Em espera: paradas no desvio, centradas na zona visível
    const parked = this.simulation.parked();
    const { from, to } = this.holdRange;
    const room = Math.floor((to - from) / (MOTION.minGap * 1.1)) + 1;
    const shown = Math.min(parked.length, room);
    const spacing = shown > 1 ? Math.min(1.9, (to - from) / (shown - 1)) : 0;
    const first = (from + to - spacing * (shown - 1)) / 2;
    for (let i = 0; i < shown; i++) {
      const box = this.boxes.get(parked[i]);
      this.placeBox(box, this.paths.hold, first + i * spacing);
      box.setProcessing(false);
      visible.add(parked[i]);
    }
    for (const [id, box] of this.boxes) box.setVisible(visible.has(id));
    this.moveLine();
  }

  /** Projetos visíveis: os cubos de vidro dão-lhes espaço. */
  obstacles() {
    const list = this.obstacleList ??= [];
    list.length = 0;
    for (const box of this.boxes.values()) if (box.group.visible) list.push(box.group.position);
    return list;
  }

  rebuildVolumes() {
    this.volumes = [...this.stations.values()].flatMap((station) => station.hitVolumes);
    for (const box of this.boxes.values()) if (box.group.visible) this.volumes.push(box.hit);
  }

  getTouchPoints() {
    const points = [];
    for (const box of this.boxes.values()) {
      const { x, y, z } = box.group.position;
      if (!box.group.visible || insideStation(x, z)) continue;
      points.push({ target: box.hit.userData.target, position: new THREE.Vector3(x, y + BOX.height / 2, z) });
    }
    return points;
  }

  /* ---------------- Estado de interação ---------------- */

  /** @param {{type:'project'|'station', id:string} | null} target */
  setHover(target) {
    if (sameTarget(target, this.hovered)) return;
    if (this.hovered?.type === 'project') this.simulation.setHold(this.hovered.id, false);
    this.hovered = target;
    // a caixa apontada abranda até parar, para dar tempo de clicar
    if (target?.type === 'project') this.simulation.setHold(target.id, true);
    this.rig.calm = Boolean(target);
    this.applyFlags();
  }

  setSelection(target) {
    this.selected = target;
    this.applyFlags();
  }

  /** Destaca na esteira os projetos de uma fase (ou nenhum). */
  setHighlight(stage) {
    this.highlight = stage;
    this.applyFlags();
  }

  applyFlags() {
    const { hovered, selected, highlight } = this;
    for (const project of this.projects) {
      const target = { type: 'project', id: project.id };
      this.boxes.get(project.id)?.setFlags({
        hovered: sameTarget(hovered, target),
        selected: sameTarget(selected, target),
        highlighted: highlight === project.stage,
        dimmed: Boolean(highlight) && highlight !== project.stage,
      });
    }
    for (const station of this.stations.values()) {
      const target = { type: 'station', id: station.id };
      station.setState({
        hovered: sameTarget(hovered, target),
        selected: sameTarget(selected, target) || highlight === station.id,
      });
    }
    this.dirty = true;
  }

  isProcessing(stage) { return this.simulation.isProcessing(stage); }

  /** Posição no ecrã (píxeis do contentor) do topo de uma caixa ou estação. */
  getScreenPosition(target, out = {}) {
    const world = this.scratch ??= new THREE.Vector3();
    if (target.type === 'station') {
      const station = this.stations.get(target.id);
      if (!station) return null;
      world.copy(station.anchor);
    } else {
      const box = this.boxes.get(target.id);
      if (!box?.group.visible) return null;
      world.copy(box.group.position).y += BOX.height + 0.12;
    }
    world.project(this.camera);
    out.x = ((world.x + 1) / 2) * this.container.clientWidth;
    out.y = ((1 - world.y) / 2) * this.container.clientHeight;
    out.visible = world.z < 1 && Math.abs(world.x) <= 1.02 && Math.abs(world.y) <= 1.02;
    return out;
  }

  /**
   * Percurso de câmara guiado (por scroll): t=0 é a vista geral; depois a câmara visita cada
   * estação por ordem, com uma pausa em cada uma.
   * @param {number} t  progresso de 0 a 1
   * @returns {string|null}  fase em que a câmara está parada, ou null durante a viagem
   */
  tour(t) {
    const { rig } = this;
    const stops = LAYOUT.stations;
    const n = stops.length;
    const x = THREE.MathUtils.clamp(t, 0, 1) * n;
    const segment = Math.min(n - 1, Math.floor(x));
    const frac = x - segment;
    // pausa de 20% no início e no fim de cada troço; a viagem ocupa os 60% do meio
    const travel = THREE.MathUtils.smootherstep(frac, 0.2, 0.8);

    const direction = rig.home.position.clone().sub(rig.home.target).normalize();
    const keyframe = (k) => {
      if (k === 0) return { position: rig.home.position.clone(), target: rig.home.target.clone() };
      const { x: sx, z: sz } = stops[k - 1];
      const target = new THREE.Vector3(sx, 0.7, sz);
      return { position: direction.clone().multiplyScalar(rig.home.distance * 0.42).add(target), target };
    };
    const from = keyframe(segment);
    const to = keyframe(segment + 1);
    rig.moveTo(from.position.lerp(to.position, travel), from.target.lerp(to.target, travel));

    if (travel >= 1) return stops[segment].stage;
    if (travel <= 0) return segment > 0 ? stops[segment - 1].stage : null;
    return null;
  }

  /* ---------------- Interior das estações ---------------- */

  getInterior(id) {
    let interior = this.interiors.get(id);
    if (!interior) {
      interior = createStationInterior(STAGES.find((stage) => stage.id === id), {
        environment: (this.interiorEnvironment ??= createInteriorEnvironment(this.renderer)).texture,
        textures: this.materials.textures,
        anisotropy: Math.min(8, this.renderer.capabilities.getMaxAnisotropy()),
        reducedMotion: this.reducedMotion,
      });
      this.interiors.set(id, interior);
      // prepara os shaders durante o voo, para não haver soluço ao entrar
      this.renderer.toneMapping = THREE.NeutralToneMapping;
      this.renderer.compileAsync?.(interior.scene, interior.camera).catch(() => {});
      this.renderer.toneMapping = THREE.NoToneMapping;
    }
    interior.resize(Math.max(1, this.container.clientWidth), Math.max(1, this.container.clientHeight));
    return interior;
  }

  /** Voa até à estação e entra; se já estiver dentro de outra, muda de sala. */
  enterStation(id) {
    if (!this.stations.has(id)) return;
    if (this.visit) {
      if (this.visit.phase === 'inside' && this.visit.id !== id) this.visit.next = id;
      return;
    }
    const config = LAYOUT.stations.find((item) => item.stage === id);
    const normal = new THREE.Vector3(Math.sin(config.rotation), 0, Math.cos(config.rotation));
    const door = new THREE.Vector3(config.x, 0.6, config.z).addScaledVector(normal, STATION.depth / 2);
    if (config.pillars) door.x += config.pillars[0];
    this.visit = {
      id, phase: 'in', t: 0, door, end: door.clone().addScaledVector(normal, 1.15), interior: this.getInterior(id), next: null,
    };
    this.callbacks.onVisit?.('flying', id);
    this.dirty = true;
  }

  leaveStation() {
    if (this.visit?.phase === 'inside') this.visit.next = 'out';
  }

  /** Avança a visita. Devolve verdadeiro quando o interior está no ecrã. */
  advanceVisit(dt) {
    const { visit } = this;
    const { smoothstep, smootherstep } = THREE.MathUtils;
    if (visit.phase === 'inside') {
      visit.t += dt;
      if (visit.next) {
        visit.closing = (visit.closing ?? 0) + dt / 0.4;
        this.callbacks.onVeil?.(Math.min(1, visit.closing));
        if (visit.closing >= 1) {
          const { next } = visit;
          visit.next = null;
          visit.closing = 0;
          if (next === 'out') {
            visit.phase = 'out';
            visit.t = this.reducedMotion ? 0 : 1;
            this.callbacks.onVisit?.('leaving', visit.id);
            return false;
          }
          visit.id = next;
          visit.interior = this.getInterior(next);
          visit.interior.restart();
          visit.t = 0;
          // a porta exterior passa a ser a da nova estação, para o voo de saída
          const config = LAYOUT.stations.find((item) => item.stage === next);
          const normal = new THREE.Vector3(Math.sin(config.rotation), 0, Math.cos(config.rotation));
          visit.door.set(config.x + (config.pillars?.[0] ?? 0), 0.6, config.z).addScaledVector(normal, STATION.depth / 2);
          visit.end.copy(visit.door).addScaledVector(normal, 1.15);
          this.callbacks.onVisit?.('inside', next);
        }
      } else {
        this.callbacks.onVeil?.(1 - smoothstep(visit.t, 0, 0.6));
      }
      visit.interior.update(dt, this.rig.pointer);
      return true;
    }

    const direction = visit.phase === 'in' ? 1 : -1;
    visit.t += (direction * dt) / 1.7;
    if (this.reducedMotion && direction > 0) visit.t = 1;
    if (visit.t >= 1 && direction > 0) {
      visit.phase = 'inside';
      visit.t = 0;
      visit.interior.restart();
      visit.interior.update(0, this.rig.pointer);
      this.callbacks.onVeil?.(1);
      this.callbacks.onVisit?.('inside', visit.id);
      return true;
    }
    if (visit.t <= 0 && direction < 0) {
      this.visit = null;
      this.dirty = true;
      this.callbacks.onVeil?.(0);
      this.callbacks.onVisit?.('outside', null);
      return false;
    }
    this.callbacks.onVeil?.(smoothstep(visit.t, 0.74, 0.97));
    // da vista atual até à porta: primeiro vira-se para a estação, depois aproxima-se
    const move = smootherstep(visit.t, 0, 1);
    const fly = this.flyCamera;
    const look = this.lookScratch ??= new THREE.Vector3();
    const aim = this.aimScratch ??= new THREE.Vector3();
    const heading = this.headingScratch ??= new THREE.Vector3();
    const { target } = this.rig.controls;
    const tan = (degrees) => Math.tan(THREE.MathUtils.degToRad(degrees / 2));
    // a lente abre à medida que se chega: a altura enquadrada encolhe sempre ao mesmo ritmo
    heading.subVectors(this.camera.position, target);
    const wide = heading.length() * tan(CAMERA.fov);
    aim.subVectors(visit.end, visit.door);
    const close = aim.length() * tan(48);
    fly.fov = CAMERA.fov + (48 - CAMERA.fov) * move;
    const distance = (wide * (close / wide) ** move) / tan(fly.fov);
    heading.normalize().lerp(aim.normalize(), move).normalize();
    look.lerpVectors(target, visit.door, smoothstep(visit.t, 0, 0.7));
    fly.aspect = this.camera.aspect;
    fly.near = Math.max(0.05, distance * 0.08);
    fly.far = distance + 120;
    fly.updateProjectionMatrix();
    fly.position.copy(look).addScaledVector(heading, distance);
    fly.lookAt(look);
    return false;
  }

  /* ---------------- Ciclo ---------------- */

  syncLoop() {
    if (this.disposed) return;
    const run = this.visible && !document.hidden;
    this.lastTick = null;
    this.renderer.setAnimationLoop(run ? this.tick : null);
  }

  resize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.rig.resize(width, height, { bottomInset: this.bottomInset });
    this.rig.update(0, false);
    this.visit?.interior.resize(width, height);
    this.renderFrame();
  }

  tick(now) {
    const raw = this.lastTick === null ? 1 / 60 : (now - this.lastTick) / 1000;
    this.lastTick = now;
    this.advance(Math.min(raw, 0.05));
    this.measure(raw);
  }

  /** Um passo completo. Só desenha quando algo mudou. */
  advance(dt) {
    if (this.visit && this.advanceVisit(dt)) {
      this.draw();
      return;
    }
    let changed = this.dirty || Boolean(this.visit);
    this.dirty = false;
    if (this.playing) {
      const scaled = dt * this.speed;
      this.time += scaled;
      this.simulation.step(scaled);
      this.moveLine();
      this.conveyor.update(this.time, this.obstacles());
      changed = true;
    }
    if (this.rig.update(dt, this.playing)) changed = true;
    for (const box of this.boxes.values()) {
      if (box.update(this.time, dt)) changed = true;
    }
    for (const station of this.stations.values()) {
      station.setState({ processing: this.simulation.isProcessing(station.id) });
      if (station.update(this.time, dt)) changed = true;
    }
    if (changed) {
      this.draw();
      this.interaction.refresh();
      this.callbacks.onRender?.();
    }
  }

  draw() {
    this.renderer.info.reset();
    const { visit } = this;
    const inside = visit?.phase === 'inside';
    this.renderer.toneMapping = inside ? THREE.NeutralToneMapping : THREE.NoToneMapping;
    if (inside) this.renderer.render(visit.interior.scene, visit.interior.camera);
    else this.renderer.render(this.scene, visit ? this.flyCamera : this.camera);
  }

  renderFrame() {
    for (const box of this.boxes.values()) box.update(this.time, 0);
    for (const station of this.stations.values()) station.update(this.time, 0);
    this.draw();
    this.callbacks.onRender?.();
  }

  /** Reduz a resolução se o dispositivo não acompanhar. */
  measure(raw) {
    if (raw > 0.2 || !this.playing) return;
    const stats = this.frameStats;
    stats.elapsed += raw;
    stats.frames += 1;
    if (stats.elapsed < 1) return;
    stats.fps = stats.frames / stats.elapsed;
    stats.slow = stats.fps < 42 ? stats.slow + 1 : 0;
    stats.elapsed = 0;
    stats.frames = 0;
    if (stats.slow >= 3 && this.pixelRatio > 1) {
      stats.slow = 0;
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      this.resize();
    }
  }

  /* ---------------- API pública ---------------- */

  play() { this.playing = true; this.dirty = true; }

  pause() { this.playing = false; this.dirty = true; }

  getStats() {
    const { render, memory } = this.renderer.info;
    return {
      fps: Math.round(this.frameStats.fps),
      calls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
      pixelRatio: this.pixelRatio,
      time: this.time,
      playing: this.playing,
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.interaction.dispose();
    this.rig.dispose();

    this.interiors.forEach((interior) => interior.dispose());
    for (const box of this.boxes.values()) box.dispose();
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set(Object.values(this.materials.textures));
    this.scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
      if (object.isInstancedMesh) object.dispose();
    });
    Object.values(this.materials).forEach((material) => material.isMaterial && materials.add(material));
    materials.forEach((material) => {
      Object.values(material).forEach((value) => value?.isTexture && textures.add(value));
    });
    [...geometries, ...materials, ...textures].forEach((resource) => resource.dispose());
    this.boxAssets.dispose();
    this.lighting.dispose();
    this.interiorEnvironment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
  }
}
