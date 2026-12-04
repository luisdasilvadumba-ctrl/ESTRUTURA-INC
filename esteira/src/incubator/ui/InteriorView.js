/** Interface por cima do interior de uma estação: cartão com tópicos, navegação e saída. */
import { STAGES, getStage } from '../data/incubation-stages.js?v=7';
import { INTERIORS } from '../data/interiors.js?v=7';
import { button, el } from './dom.js?v=7';

export function createInteriorView(root, { onExit, onTopic, onStage, onProjects, onPointer }) {
  const veil = el('div', { class: 'inc-veil', 'aria-hidden': 'true' });
  const cursor = el('span', { class: 'inc-inside__cursor', 'aria-hidden': 'true', text: '×' });
  const backdrop = el('div', { class: 'inc-inside__backdrop', onClick: () => onExit() });
  const card = el('section', { class: 'inc-inside__card', 'aria-label': 'Interior da estação' });
  const exit = button({ class: 'inc-inside__exit', onClick: () => onExit() },
    el('span', { 'aria-hidden': 'true', text: '←' }), ' Voltar à esteira');
  const layer = el('div', { class: 'inc-inside', hidden: true }, backdrop, cursor, exit, card);
  root.append(veil, layer);

  layer.addEventListener('pointermove', (event) => {
    const box = layer.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    onPointer((x / box.width) * 2 - 1, 1 - (y / box.height) * 2);
    cursor.style.transform = `translate(${x}px, ${y}px)`;
    cursor.classList.toggle('is-on', event.pointerType === 'mouse' && event.target === backdrop);
  });
  layer.addEventListener('pointerleave', () => cursor.classList.remove('is-on'));

  function render(id) {
    const stage = getStage(id);
    const { title, topics } = INTERIORS[id];
    const at = STAGES.indexOf(stage);
    const items = topics.map((topic, index) => {
      const bodyId = `inc-topic-${id}-${index}`;
      const toggle = button({
        class: 'inc-topic__toggle',
        'aria-controls': bodyId,
        onClick: () => select(index),
      }, el('span', { text: topic.title }), el('i', { 'aria-hidden': 'true' }));
      const item = el('li', { class: 'inc-topic' }, el('h3', null, toggle),
        el('div', { class: 'inc-topic__body', id: bodyId }, el('p', { text: topic.text })));
      return { item, toggle };
    });
    const select = (index) => {
      items.forEach(({ item, toggle }, i) => {
        item.classList.toggle('is-open', i === index);
        toggle.setAttribute('aria-expanded', String(i === index));
      });
      onTopic(index);
    };
    const step = (offset, label, arrow) => {
      const target = STAGES[at + offset];
      return button({
        class: 'inc-inside__step',
        disabled: !target,
        'aria-label': target ? `${label}: ${target.shortName}` : label,
        onClick: () => target && onStage(target.id),
      }, arrow);
    };
    card.replaceChildren(
      el('p', { class: 'inc-inside__kicker', text: `Etapa 0${stage.order} / 0${STAGES.length} · ${stage.shortName}` }),
      el('h2', { text: title }),
      el('ul', null, ...items.map(({ item }) => item)),
      el('div', { class: 'inc-inside__foot' },
        button({ class: 'inc-inside__projects', text: 'Ver projetos desta etapa', onClick: () => onProjects(id) }),
        step(-1, 'Etapa anterior', '‹'), step(1, 'Etapa seguinte', '›')),
    );
    select(0);
  }

  return {
    /** opacidade do véu que esconde a passagem entre cenas */
    setVeil(value) {
      veil.style.opacity = value.toFixed(3);
    },
    show(id) {
      render(id);
      layer.hidden = false;
      requestAnimationFrame(() => layer.classList.add('is-on'));
      exit.focus({ preventScroll: true });
    },
    hide() {
      layer.classList.remove('is-on');
      cursor.classList.remove('is-on');
      layer.hidden = true;
    },
  };
}
