/**
 * Câmara: enquadramento automático da cena, rotação e zoom limitados
 * (OrbitControls), aproximação suave à seleção e um balanço quase impercetível.
 *
 * Os controlos movem uma câmara auxiliar; a que desenha é uma cópia com o
 * balanço somado, para os dois movimentos nunca se acumularem.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA } from './config.js?v=7';

const UP = new THREE.Vector3(0, 1, 0);
const rad = THREE.MathUtils.degToRad;

export class CameraRig {
  constructor(domElement, { reducedMotion = false, onChange } = {}) {
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 6, 420);
    this.rig = this.camera.clone();
    this.reducedMotion = reducedMotion;
    this.onChange = onChange;
    this.portrait = null;
    this.home = { position: new THREE.Vector3(), target: new THREE.Vector3(), distance: 30 };
    this.points = CAMERA.frame.map((p) => new THREE.Vector3(...p));

    this.pointer = new THREE.Vector2();
    this.smoothed = new THREE.Vector2();
    this.calm = false;
    this.swayTime = 0;
    this.tween = null;
    this.offset = new THREE.Vector2();
    this.offsetGoal = new THREE.Vector2();
    this.scaleGoal = 1;
    this.size = new THREE.Vector2(1, 1);
    this.insets = { bottom: 0 };
    this.interacting = false;
    this.dirty = true;

    const controls = new OrbitControls(this.rig, domElement);
    controls.enableDamping = !reducedMotion;
    controls.dampingFactor = 0.09;
    controls.rotateSpeed = 0.55;
    controls.zoomSpeed = 0.8;
    controls.screenSpacePanning = false;
    this.controls = controls;

    this.onStart = () => {
      this.interacting = true;
      this.tween = null;
    };
    this.onEnd = () => { this.interacting = false; };
    this.onControlsChange = () => {
      this.dirty = true;
      this.onChange?.();
    };
    controls.addEventListener('start', this.onStart);
    controls.addEventListener('end', this.onEnd);
    controls.addEventListener('change', this.onControlsChange);
  }

  /** Distância e alvo que fazem caber os pontos de referência no contentor. */
  fit(azimuth, elevation, aspect, bottomInset) {
    const direction = new THREE.Vector3(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation),
    );
    const forward = direction.clone().negate();
    const right = new THREE.Vector3().crossVectors(forward, UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward);
    const tanV = Math.tan(rad(CAMERA.fov / 2));
    const tanH = tanV * aspect;
    // fração útil: reserva uma faixa em baixo para a barra de controlos
    const marginY = 0.94 * (1 - bottomInset);
    const marginX = 0.97;

    const target = new THREE.Vector3(...CAMERA.target);
    const relative = new THREE.Vector3();
    let distance = 20;
    for (let pass = 0; pass < 6; pass++) {
      distance = 0;
      for (const point of this.points) {
        relative.subVectors(point, target);
        const depth = relative.dot(forward);
        distance = Math.max(
          distance,
          Math.abs(relative.dot(right)) / (tanH * marginX) - depth,
          Math.abs(relative.dot(up)) / (tanV * marginY) - depth,
        );
      }
      // recentra a composição projetada
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const point of this.points) {
        relative.subVectors(point, target);
        const depth = distance + relative.dot(forward);
        const x = relative.dot(right) / (depth * tanH);
        const y = relative.dot(up) / (depth * tanV);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      target
        .addScaledVector(right, ((minX + maxX) / 2) * distance * tanH)
        .addScaledVector(up, ((minY + maxY) / 2) * distance * tanV);
    }
    return { target, distance, position: direction.multiplyScalar(distance).add(target) };
  }

  resize(width, height, { bottomInset = 0 } = {}) {
    this.size.set(width, height);
    const aspect = width / height;
    const portrait = aspect < 0.9;
    const view = portrait ? CAMERA.portrait : CAMERA.landscape;
    const azimuth = rad(view.azimuth);
    const elevation = rad(view.elevation);
    this.home = this.fit(azimuth, elevation, aspect, height ? bottomInset / height : 0);

    const { limits } = CAMERA;
    const { controls } = this;
    controls.minAzimuthAngle = azimuth - rad(limits.azimuth);
    controls.maxAzimuthAngle = azimuth + rad(limits.azimuth);
    controls.minPolarAngle = rad(90 - limits.maxElevation);
    controls.maxPolarAngle = rad(90 - limits.minElevation);
    controls.minDistance = this.home.distance * limits.minZoom;
    controls.maxDistance = this.home.distance * limits.maxZoom;
    // em ecrãs estreitos um dedo desloca a vista; dois aproximam e rodam
    controls.touches = portrait
      ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
      : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    this.camera.aspect = aspect;
    // Só repõe a vista quando muda a orientação: um simples redimensionar
    // não deve desfazer o que o utilizador ajustou.
    const orientationChanged = this.portrait !== portrait;
    this.portrait = portrait;
    if (orientationChanged || !this.userMoved()) this.reset(true);
    this.applyOffset();
    this.dirty = true;
  }

  userMoved() {
    if (!this.lastHome) return false;
    return this.rig.position.distanceTo(this.lastHome.position) > 0.05
      || this.controls.target.distanceTo(this.lastHome.target) > 0.05;
  }

  reset(immediate = false) {
    const { position, target } = this.home;
    this.lastHome = { position: position.clone(), target: target.clone() };
    this.moveTo(position, target, immediate);
  }

  moveTo(position, target, immediate = false) {
    if (immediate || this.reducedMotion) {
      this.tween = null;
      this.rig.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
      this.dirty = true;
      return;
    }
    this.tween = { position: position.clone(), target: target.clone() };
  }

  zoom(factor) {
    const { controls } = this;
    const target = this.tween?.target ?? controls.target;
    const offset = (this.tween?.position ?? this.rig.position).clone().sub(target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance));
    this.moveTo(offset.add(target), target.clone());
  }

  rotate(azimuthStep, elevationStep) {
    const { controls } = this;
    // parte do destino em curso, para cliques seguidos se somarem
    const target = this.tween?.target ?? controls.target;
    const offset = (this.tween?.position ?? this.rig.position).clone().sub(target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta = THREE.MathUtils.clamp(
      spherical.theta + azimuthStep, controls.minAzimuthAngle, controls.maxAzimuthAngle,
    );
    spherical.phi = THREE.MathUtils.clamp(
      spherical.phi + elevationStep, controls.minPolarAngle, controls.maxPolarAngle,
    );
    this.moveTo(offset.setFromSpherical(spherical).add(target), target.clone());
  }

  /** Desloca (píxeis) e reduz a imagem para a cena não ficar atrás de um painel. */
  setViewShift(x, y, scale = 1) {
    this.offsetGoal.set(x, y);
    this.scaleGoal = scale;
    if (this.reducedMotion) {
      this.offset.copy(this.offsetGoal);
      this.camera.zoom = scale;
      this.applyOffset();
    }
    this.dirty = true;
  }

  applyOffset() {
    const { x: width, y: height } = this.size;
    if (Math.abs(this.offset.x) > 0.1 || Math.abs(this.offset.y) > 0.1) {
      this.camera.setViewOffset(width, height, this.offset.x, this.offset.y, width, height);
    } else {
      this.camera.clearViewOffset();
    }
    this.camera.updateProjectionMatrix();
  }

  setPointer(x, y) { this.pointer.set(x, y); }

  /**
   * @param {boolean} sway  permite o balanço automático
   * @returns {boolean} verdadeiro se a imagem mudou
   */
  update(dt, sway) {
    const { controls, rig } = this;
    let changed = this.dirty;
    this.dirty = false;
    const k = 1 - Math.exp(-dt * 4.5);

    if (this.tween) {
      rig.position.lerp(this.tween.position, k);
      controls.target.lerp(this.tween.target, k);
      if (rig.position.distanceTo(this.tween.position) < 0.02) this.tween = null;
      changed = true;
    }

    // limita o deslocamento do alvo à zona da cena
    const clampedX = THREE.MathUtils.clamp(controls.target.x, -11, 11);
    const clampedZ = THREE.MathUtils.clamp(controls.target.z, -7.5, 4.5);
    const dx = clampedX - controls.target.x;
    const dz = clampedZ - controls.target.z;
    if (dx || dz) {
      controls.target.x = clampedX;
      controls.target.z = clampedZ;
      rig.position.x += dx;
      rig.position.z += dz;
    }
    if (controls.update()) changed = true;

    const { camera } = this;
    if (this.offset.distanceTo(this.offsetGoal) > 0.5 || Math.abs(camera.zoom - this.scaleGoal) > 0.002) {
      this.offset.lerp(this.offsetGoal, k);
      camera.zoom += (this.scaleGoal - camera.zoom) * k;
      this.applyOffset();
      changed = true;
    } else if (!this.offset.equals(this.offsetGoal) || camera.zoom !== this.scaleGoal) {
      this.offset.copy(this.offsetGoal);
      camera.zoom = this.scaleGoal;
      this.applyOffset();
      changed = true;
    }

    // Balanço: pára enquanto se aponta para algo, para o alvo não fugir
    const alive = sway && !this.reducedMotion;
    if (alive && !this.calm && !this.interacting) {
      this.swayTime += dt;
      this.smoothed.lerp(this.pointer, 1 - Math.exp(-dt * 2.2));
      changed = true;
    }
    const azimuth = Math.sin(this.swayTime * 0.17) * 0.012 - this.smoothed.x * 0.11;
    const lift = Math.sin(this.swayTime * 0.12) * 0.004 + this.smoothed.y * 0.05;
    this.camera.position.copy(rig.position).sub(controls.target);
    this.camera.position.applyAxisAngle(UP, azimuth);
    this.camera.position.y += this.camera.position.length() * lift;
    this.camera.position.add(controls.target);
    this.camera.lookAt(controls.target);
    this.camera.updateMatrixWorld();
    return changed;
  }

  dispose() {
    this.controls.removeEventListener('start', this.onStart);
    this.controls.removeEventListener('end', this.onEnd);
    this.controls.removeEventListener('change', this.onControlsChange);
    this.controls.dispose();
  }
}
