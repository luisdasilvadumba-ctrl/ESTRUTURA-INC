/** Tooltip HTML que acompanha a caixa (ou estação) e fica sempre dentro da área visível. */
import { getStage } from '../data/incubation-stages.js?v=7';
import { button, el, plural, progressBar, stageName, statusBadge } from './dom.js?v=7';
import { STATION_STATES } from './StationPanel.js?v=7';

const MARGIN = 8;

export function createTooltip(root) {
  const element = el('div', { class: 'inc-tooltip', role: 'tooltip', hidden: true });
  root.append(element);
  let target = null;
  let size = { width: 0, height: 0 };

  function content(data, onDetails) {
    const details = onDetails && button({ class: 'inc-button inc-button--wide', onClick: onDetails, text: 'Ver detalhes' });
    if (data.type === 'project') {
      const { project } = data;
      return [
        el('strong', { text: project.title }),
        el('span', { class: 'inc-tooltip__line', text: stageName(project.stage) }),
        statusBadge(project.status),
        progressBar(project.progress),
        details,
      ];
    }
    const stage = getStage(data.stage);
    return [
      el('strong', { text: stage.name }),
      el('span', { class: 'inc-tooltip__line', text: plural(data.count, 'projeto', 'projetos') }),
      el('span', { class: 'inc-state', dataset: { state: data.state }, text: STATION_STATES[data.state] }),
      details,
    ];
  }

  return {
    element,
    get target() { return target; },
    show(nextTarget, data, { onDetails } = {}) {
      target = nextTarget;
      element.replaceChildren(...content(data, onDetails).filter(Boolean));
      element.classList.toggle('is-actionable', Boolean(onDetails));
      element.dataset.type = nextTarget.type;
      element.dataset.id = nextTarget.id;
      element.hidden = false;
      size = { width: element.offsetWidth, height: element.offsetHeight };
    },
    /**
     * @param {{x:number,y:number,visible:boolean}|null} point  topo do alvo
     * @param {{width:number,height:number}} bounds             área utilizável
     */
    place(point, bounds) {
      if (!target) return;
      if (!point) {
        element.style.visibility = 'hidden';
        return;
      }
      const clamp = (value, max) => Math.max(MARGIN, Math.min(value, max - MARGIN));
      const x = clamp(point.x - size.width / 2, bounds.width - size.width);
      // nas estações sobe mais, para não tapar o botão que lá está
      let y = point.y - size.height - (target.type === 'station' ? 40 : 14);
      if (y < MARGIN) y = point.y + 46; // sem espaço por cima: passa para baixo
      y = clamp(y, bounds.height - size.height);
      element.style.visibility = '';
      element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    },
    hide() {
      target = null;
      element.hidden = true;
    },
  };
}
