import { STAGES } from '../data/incubation-stages.js?v=7';
import { button, el, plural, projectRow } from './dom.js?v=7';

export const STATION_STATES = {
  processing: 'A processar',
  active: 'Operacional',
  idle: 'Sem projetos',
};

const projectList = (projects, onSelect) => (projects.length
  ? el('ul', { class: 'inc-list' }, projects.map((project) => projectRow(project, onSelect)))
  : el('p', { class: 'inc-empty', text: 'Nenhum projeto nesta fase.' }));

/**
 * @param {import('../types').IncubationStage} stage
 * @param {object} options  projects, state, pinned, canHighlight, onSelectProject, onTogglePin
 */
export function renderStationPanel(stage, { projects, state, pinned, canHighlight, onSelectProject, onTogglePin }) {
  return {
    eyebrow: `Fase ${stage.order} de ${STAGES.length}`,
    title: stage.name,
    body: [
      el('section', { class: 'inc-section' },
        el('p', { class: 'inc-lead', text: stage.description }),
        el('p', { class: 'inc-meta' },
          el('span', { text: plural(projects.length, 'projeto', 'projetos') }),
          el('span', { class: 'inc-state', dataset: { state, live: stage.id }, text: STATION_STATES[state] }),
        ),
        canHighlight && button({
          class: 'inc-button inc-button--wide',
          'aria-pressed': String(pinned),
          onClick: onTogglePin,
          text: pinned ? 'Retirar o destaque da esteira' : 'Manter o destaque na esteira',
        }),
      ),
      el('section', { class: 'inc-section' },
        el('h3', { text: 'Projetos nesta fase' }),
        projectList(projects, onSelectProject),
      ),
    ],
  };
}

/** Todas as fases e projetos: alternativa por teclado e vista sem WebGL. */
export function renderProjectIndex({ projectsByStage, onSelectProject, onSelectStage }) {
  return {
    eyebrow: 'Incubadora',
    title: 'Projetos',
    body: STAGES.map((stage) => {
      const projects = projectsByStage(stage.id);
      return el('section', { class: 'inc-section' },
        el('h3', null, button({
          class: 'inc-link',
          dataset: { stage: stage.id },
          onClick: () => onSelectStage(stage.id),
          text: `${stage.order}. ${stage.name} (${projects.length})`,
        })),
        projectList(projects, onSelectProject),
      );
    }),
  };
}
