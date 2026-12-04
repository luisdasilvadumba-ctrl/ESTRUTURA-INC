/** Pequenas ajudas de DOM. Os textos entram sempre como texto, nunca como HTML. */
import { getStage, getStatus } from '../data/incubation-stages.js?v=7';

/**
 * @param {string} tag
 * @param {object|null} props  class, text, dataset, style, on{Evento}, atributos
 * @param {...(Node|string|false|null)} children
 */
export function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style') Object.entries(value).forEach(([k, v]) => node.style.setProperty(k, v));
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child !== false && child !== null && child !== undefined));
  return node;
}

export const button = (props, ...children) => el('button', { type: 'button', ...props }, ...children);

const dateFormat = new Intl.DateTimeFormat('pt-PT', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

export function formatDate(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date);
}

export const stageName = (id) => getStage(id)?.name ?? id;

export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

export function statusBadge(id) {
  const status = getStatus(id);
  return el('span', { class: 'inc-status', style: { '--status': status.color } }, status.label);
}

export function progressBar(value, label = 'Progresso') {
  return el('div', { class: 'inc-progress' },
    el('div', {
      class: 'inc-progress__track',
      role: 'progressbar',
      'aria-label': label,
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': String(value),
    }, el('span', { style: { width: `${value}%` } })),
    el('span', { class: 'inc-progress__value', text: `${value}%` }),
  );
}

/** Linha clicável de um projeto (listas dos painéis e vista sem WebGL). */
export function projectRow(project, onSelect) {
  return el('li', null,
    button({ class: 'inc-row', dataset: { project: project.id }, onClick: () => onSelect(project.id) },
      el('span', { class: 'inc-row__title', text: project.title }),
      statusBadge(project.status),
      el('span', { class: 'inc-row__code', text: project.id }),
      progressBar(project.progress, `Progresso de ${project.title}`),
    ),
  );
}
