/**
 * Câmara 3/4: enquadramento que se adapta ao contentor, deriva lenta e
 * paralaxe subtil com o cursor, sempre em torno da composição de referência.
 */
import * as THREE from 'three';
import { FRAME, REFERENCE_DISTANCE } from './ConveyorPath.js';

export class CameraController {
  /**
   * @param {object} options
   *   parallax      0 desativa a resposta ao cursor
   *   zoom          > 1 aproxima
   *   offset        {x, y} desloca a composição (fração do contentor), útil
   *                 para a encostar à direita quando houver texto à esquerda
   *   pointerTarget elemento que recebe os eventos do cursor
   */
  constructor({ parallax = 1, zoom = 1, offset = { x: 0, y: 0 }, pointerTarget = window } = {}) {
    this.camera = new THREE.PerspectiveCamera(FRAME.fov, 1, 0.5, 80);
    this.parallax = parallax;
    this.zoom = zoom;
    this.offset = offset;
    this.enabled = true;
    this.pointer = new THREE.Vector2();
    this.smoothed = new THREE.Vector2();
    this.pointerTarget = pointerTarget;

    this.onPointerMove = (event) => {
      if (event.pointerType === 'touch') return;
      this.pointer.set(
        THREE.MathUtils.clamp((event.clientX / window.innerWidth) * 2 - 1, -1, 1),
        THREE.MathUtils.clamp((event.clientY / window.innerHeight) * 2 - 1, -1, 1),
      );
    };
    this.onPointerLeave = () => this.pointer.set(0, 0);
    pointerTarget.addEventListener('pointermove', this.onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', this.onPointerLeave);
    this.update(0, 0);
  }

  resize(width, height) {
    const aspect = width / height;
    const frameAspect = FRAME.width / FRAME.height;
    const tan = Math.tan(THREE.MathUtils.degToRad(FRAME.fov / 2));
    // Contentores estreitos: ajusta à largura, tolerando cortar um pouco das
    // pontas que já estão na penumbra.
    const fit = aspect >= frameAspect ? 1 : Math.max(1, (frameAspect * 0.86) / aspect);
    this.camera.aspect = aspect;
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((tan * fit) / this.zoom));
    if (this.offset.x || this.offset.y) {
      this.camera.setViewOffset(width, height, -this.offset.x * width, -this.offset.y * height, width, height);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  /**
   * @param {number} dt    tempo real do frame (a paralaxe continua em pausa)
   * @param {number} time  tempo da animação (a deriva para em pausa)
   */
  update(dt, time) {
    if (!this.enabled) return;
    this.smoothed.lerp(this.pointer, 1 - Math.exp(-dt * 2.4));
    const driftX = Math.sin(time * 0.16) * 0.016;
    const driftY = Math.sin(time * 0.11) * 0.008;
    const azimuth = driftX + this.smoothed.x * 0.055 * this.parallax;
    const elevation = FRAME.elevation + driftY + this.smoothed.y * 0.032 * this.parallax;
    const r = REFERENCE_DISTANCE;
    this.camera.position.set(
      Math.sin(azimuth) * Math.cos(elevation) * r,
      Math.sin(elevation) * r,
      Math.cos(azimuth) * Math.cos(elevation) * r,
    ).add(FRAME.target);
    this.camera.lookAt(FRAME.target);
  }

  get target() {
    return FRAME.target;
  }

  dispose() {
    this.pointerTarget.removeEventListener('pointermove', this.onPointerMove);
    document.documentElement.removeEventListener('pointerleave', this.onPointerLeave);
  }
}
