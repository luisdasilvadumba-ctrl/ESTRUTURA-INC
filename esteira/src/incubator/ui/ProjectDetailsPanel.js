import { el, formatDate, progressBar, stageName, statusBadge } from './dom.js?v=7';
import { renderContributors } from './ProjectContributors.js?v=7';
import { renderTimeline } from './ProjectTimeline.js?v=7';

const fact = (term, value) => el('div', null, el('dt', { text: term }), el('dd', null, value));

/** @param {import('../types').Project} project */
export function renderProjectDetails(project) {
  return {
    eyebrow: project.id,
    title: project.title,
    body: [
      el('section', { class: 'inc-section' },
        el('p', { class: 'inc-lead', text: project.description }),
        el('dl', { class: 'inc-facts' },
          fact('Código', project.id),
          fact('Estágio atual', stageName(project.stage)),
          fact('Estado', statusBadge(project.status)),
          fact('Submetido em', formatDate(project.createdAt)),
        ),
        progressBar(project.progress),
      ),
      renderContributors(project.contributors),
      renderTimeline(project),
    ],
  };
}
