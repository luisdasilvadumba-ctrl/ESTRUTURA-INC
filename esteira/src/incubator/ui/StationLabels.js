/** Botões “+” sobre cada estação, com nome, número de projetos e estado. */
import { STAGES } from '../data/incubation-stages.js?v=7';
import { button, el, plural } from './dom.js?v=7';
import { STATION_STATES } from './StationPanel.js?v=7';

export function createStationLabels(root, { onSelect, onHover }) {
  const layer = el('div', { class: 'inc-labels' });
  root.append(layer);

  const labels = STAGES.map((stage) => {
    const count = el('span', { class: 'inc-pin__count' });
    const state = el('span', { class: 'inc-pin__state' });
    const node = button({
      class: 'inc-pin',
      dataset: { stage: stage.id },
      onClick: () => onSelect(stage.id),
      onPointerenter: (event) => event.pointerType !== 'touch' && onHover(stage.id),
      onPointerleave: (event) => event.pointerType !== 'touch' && onHover(null),
      onFocus: () => onHover(stage.id),
      onBlur: () => onHover(null),
    },
    el('span', { class: 'inc-pin__plus', 'aria-hidden': 'true', text: '+' }),
    el('span', { class: 'inc-pin__text' },
      el('strong', { text: `${stage.order}. ${stage.shortName ?? stage.name}` }),
      el('small', null, count, state),
    ));
    layer.append(node);
    return { id: stage.id, name: stage.name, node, count, state, value: -1, status: '', box: null };
  });

  return {
    /** Actualiza contagem e estado; só toca no DOM quando mudam. */
    update(id, value, status) {
      const label = labels.find((item) => item.id === id);
      if (label.value === value && label.status === status) return;
      label.value = value;
      label.status = status;
      label.count.textContent = plural(value, 'projeto', 'projetos');
      label.state.textContent = STATION_STATES[status];
      label.node.dataset.state = status;
      label.node.setAttribute('aria-label',
        `${label.name}: ${plural(value, 'projeto', 'projetos')}, ${STATION_STATES[status]}. Abrir fase.`);
    },
    setActive(id) {
      for (const label of labels) label.node.classList.toggle('is-active', label.id === id);
    },
    /** Posiciona os botões e afasta na vertical os que se sobreponham. */
    place(getPoint, bounds) {
      const placed = [];
      for (const label of labels) {
        const point = getPoint(label.id);
        label.node.hidden = !point?.visible;
        if (!point?.visible) continue;
        const width = label.node.offsetWidth;
        const height = label.node.offsetHeight;
        const x = Math.max(6, Math.min(point.x - width / 2, bounds.width - width - 6));
        let y = Math.max(6, Math.min(point.y - height / 2, bounds.height - height - 6));
        for (const other of placed) {
          if (x < other.x + other.width && x + width > other.x && y < other.y + other.height && y + height > other.y) {
            y = Math.max(6, other.y - height - 4);
          }
        }
        placed.push({ x, y, width, height });
        label.node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
    },
  };
}
