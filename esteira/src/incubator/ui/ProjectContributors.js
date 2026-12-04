import { el } from './dom.js?v=7';

const initials = (name) => {
  const parts = name.split(/\s+/).filter(Boolean);
  const picked = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return picked.map((part) => [...part][0]).join('').toUpperCase();
};

/** Só endereços http(s) (ou relativos) são aceites como fotografia. */
function safeImageUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value, document.baseURI);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function avatar(contributor) {
  const fallback = () => el('span', { class: 'inc-avatar', 'aria-hidden': 'true', text: initials(contributor.name) });
  const src = safeImageUrl(contributor.avatar);
  if (!src) return fallback();
  const image = el('img', { class: 'inc-avatar', src, alt: '', referrerpolicy: 'no-referrer' });
  image.addEventListener('error', () => image.replaceWith(fallback()));
  return image;
}

/** @param {import('../types').Contributor[]} contributors */
export function renderContributors(contributors) {
  return el('section', { class: 'inc-section' },
    el('h3', { text: 'Colaboradores' }),
    contributors.length
      ? el('ul', { class: 'inc-people' }, contributors.map((person) => el('li', { dataset: { contributor: person.id } },
        avatar(person),
        el('div', null,
          el('strong', { text: person.name }),
          el('span', { class: 'inc-people__role', text: person.role }),
          el('p', { text: person.contribution }),
        ),
      )))
      : el('p', { class: 'inc-empty', text: 'Ainda sem colaboradores registados.' }),
  );
}
