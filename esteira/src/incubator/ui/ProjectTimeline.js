import { STAGES, getStage } from '../data/incubation-stages.js?v=7';
import { el } from './dom.js?v=7';

const LABELS = { done: 'Concluída', current: 'Etapa atual', next: 'Por iniciar' };

/**
 * Histórico derivado da etapa atual: as anteriores estão concluídas, as
 * seguintes por iniciar. Um projeto concluído na última fase fecha-a também.
 * @returns {{stage: import('../types').IncubationStage, state: 'done'|'current'|'next'}[]}
 */
export function buildTimeline(project) {
  const current = getStage(project.stage)?.order ?? 0;
  const finished = project.status === 'concluido' && current === STAGES.length;
  return STAGES.map((stage) => {
    let state = 'next';
    if (stage.order < current || (finished && stage.order === current)) state = 'done';
    else if (stage.order === current) state = 'current';
    return { stage, state };
  });
}

export function renderTimeline(project) {
  return el('section', { class: 'inc-section' },
    el('h3', { text: 'Histórico de incubação' }),
    el('ol', { class: 'inc-timeline' }, buildTimeline(project).map(({ stage, state }) => el(
      'li',
      { dataset: { state, stage: stage.id }, 'aria-current': state === 'current' ? 'step' : null },
      el('strong', { text: stage.name }),
      el('span', { text: LABELS[state] }),
    ))),
  );
}
