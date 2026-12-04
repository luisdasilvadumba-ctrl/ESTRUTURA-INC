/**
 * Cursor, toque e raycasting sobre o canvas. Distingue um clique de um gesto de
 * câmara e, no toque, aceita um alvo próximo quando o dedo não acerta em cheio.
 */
import * as THREE from 'three';

const CLICK_SLOP = 7;
const TOUCH_SLOP = 12;
const TOUCH_REACH = 30;

export const sameTarget = (a, b) => a === b || Boolean(a && b && a.type === b.type && a.id === b.id);

/**
 * @param {object} options
 *   element    canvas
 *   camera     câmara que desenha
 *   getVolumes () => malhas clicáveis (com userData.target)
 *   getPoints  () => [{ target, position }] para a tolerância do toque
 *   onHover    (target | null)
 *   onActivate (target | null, pointerType)
 *   onPointer  (x, y) em coordenadas -1..1, para o balanço da câmara
 */
export function createInteraction({ element, camera, getVolumes, getPoints, onHover, onActivate, onPointer }) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const projected = new THREE.Vector3();
  const hits = [];
  const pointer = { x: 0, y: 0, inside: false, down: null, count: 0 };
  let hovered = null;

  function local(event) {
    const rect = element.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width, height: rect.height };
  }

  /** Alvo sob o ponto (x, y) em píxeis do canvas; o mais próximo ganha. */
  function pick(x, y, { reach = 0 } = {}) {
    const width = element.clientWidth || 1;
    const height = element.clientHeight || 1;
    ndc.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    hits.length = 0;
    raycaster.intersectObjects(getVolumes(), false, hits);
    const direct = hits[0]?.object.userData.target ?? null;
    if (!reach || direct?.type === 'project') return direct;

    let near = null;
    let best = reach;
    for (const { target, position } of getPoints()) {
      projected.copy(position).project(camera);
      const distance = Math.hypot(((projected.x + 1) / 2) * width - x, ((1 - projected.y) / 2) * height - y);
      if (distance < best) {
        best = distance;
        near = target;
      }
    }
    return near ?? direct;
  }

  function setHovered(target) {
    if (sameTarget(target, hovered)) return;
    hovered = target;
    element.style.cursor = target ? 'pointer' : '';
    onHover(target);
  }

  const handlers = {
    pointerdown(event) {
      pointer.count += 1;
      const { x, y } = local(event);
      pointer.down = pointer.count === 1 && event.button === 0
        ? { x, y, id: event.pointerId, moved: false }
        : null;
    },
    pointermove(event) {
      const { x, y, width, height } = local(event);
      if (pointer.down && event.pointerId === pointer.down.id) {
        const slop = event.pointerType === 'touch' ? TOUCH_SLOP : CLICK_SLOP;
        if (Math.hypot(x - pointer.down.x, y - pointer.down.y) > slop) pointer.down.moved = true;
      }
      if (event.pointerType === 'touch') return;
      Object.assign(pointer, { x, y, inside: true });
      onPointer?.((x / width) * 2 - 1, (y / height) * 2 - 1);
      refresh();
    },
    pointerup(event) {
      pointer.count = Math.max(0, pointer.count - 1);
      const down = pointer.down;
      if (!down || event.pointerId !== down.id) return;
      pointer.down = null;
      if (down.moved) return;
      const { x, y } = local(event);
      const touch = event.pointerType === 'touch';
      onActivate(pick(x, y, { reach: touch ? TOUCH_REACH : 0 }), event.pointerType);
    },
    pointercancel() {
      pointer.count = Math.max(0, pointer.count - 1);
      pointer.down = null;
    },
    pointerleave(event) {
      if (event.pointerType === 'touch') return;
      pointer.inside = false;
      onPointer?.(0, 0);
      setHovered(null);
    },
  };
  for (const [type, handler] of Object.entries(handlers)) element.addEventListener(type, handler);

  /** Reavalia o que está sob o cursor (as caixas movem-se mesmo com o rato parado). */
  function refresh() {
    if (!pointer.inside) return;
    if (pointer.down?.moved) return setHovered(null);
    setHovered(pick(pointer.x, pointer.y));
  }

  return {
    refresh,
    pick,
    dispose() {
      for (const [type, handler] of Object.entries(handlers)) element.removeEventListener(type, handler);
      element.style.cursor = '';
    },
  };
}
