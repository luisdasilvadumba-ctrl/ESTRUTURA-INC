/** Painel HTML sobreposto à cena (lateral no desktop, folha inferior no telemóvel). */
import { button, el } from './dom.js?v=7';

let nextId = 0;

export function createPanel(root, { onClose, onBack }) {
  const titleId = `inc-panel-title-${++nextId}`;
  const eyebrow = el('p', { class: 'inc-panel__eyebrow' });
  const title = el('h2', { id: titleId });
  const back = button({ class: 'inc-icon', 'aria-label': 'Voltar', onClick: onBack, text: '←' });
  const close = button({ class: 'inc-icon', 'aria-label': 'Fechar painel', onClick: onClose, text: '✕' });
  const body = el('div', { class: 'inc-panel__body' });
  const element = el('aside', {
    class: 'inc-panel', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': titleId, tabindex: '-1', inert: true,
  }, el('header', null, back, el('div', null, eyebrow, title), close), body);
  root.append(element);

  let open = false;
  let key = null;
  let opener = null;

  return {
    element,
    get isOpen() { return open; },
    /**
     * @param {object} view     { eyebrow, title, body }
     * @param {object} options  key (identifica o conteúdo), canGoBack
     */
    show(view, { key: nextKey, canGoBack = false } = {}) {
      const same = open && nextKey === key;
      const scroll = body.scrollTop;
      if (!open) opener = document.activeElement;
      eyebrow.textContent = view.eyebrow;
      title.textContent = view.title;
      back.hidden = !canGoBack;
      body.replaceChildren(...view.body);
      element.dataset.view = nextKey;
      // numa actualização do mesmo conteúdo não se perde a posição de leitura
      body.scrollTop = same ? scroll : 0;
      element.inert = false;
      element.classList.add('is-open');
      const first = !same;
      open = true;
      key = nextKey;
      if (first) element.focus({ preventScroll: true });
    },
    hide() {
      if (!open) return;
      const hadFocus = element.contains(document.activeElement);
      open = false;
      key = null;
      element.classList.remove('is-open');
      element.inert = true;
      if (hadFocus && opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    },
  };
}
