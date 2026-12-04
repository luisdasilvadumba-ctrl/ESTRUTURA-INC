/** Anéis de ligação em laranja metálico, com flanges de aço e pontos de luz. */
import * as THREE from 'three';
import { Route } from './ConveyorPath.js';

const Y = new THREE.Vector3(0, 1, 0);

/** Anel torneado com chanfros, descrito pelo perfil [raio extra, altura]. */
function band(radius, profile) {
  const points = profile.map(([r, y]) => new THREE.Vector2(radius + r, y));
  return new THREE.LatheGeometry(points, 72);
}

export function createConnections(materials, glowTexture) {
  const group = new THREE.Group();
  group.name = 'Connections';
  const pulses = [];
  const ledGeometry = new THREE.SphereGeometry(0.019, 10, 8);

  function addGlow(position, color, size, opacity, phase, amount = 0.14) {
    const material = new THREE.SpriteMaterial({
      map: glowTexture,
      color,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position);
    sprite.scale.setScalar(size);
    sprite.renderOrder = 5;
    group.add(sprite);
    pulses.push({ material, property: 'opacity', base: opacity, amount, phase, speed: 1.1 });
    return sprite;
  }

  /**
   * @param {Route} route
   * @param {number} s        distância ao longo do percurso
   * @param {number} radius   raio do tubo
   */
  function addCollar(route, s, radius, { phase = 0, led = 0xffd2a6 } = {}) {
    const frame = route.frameAt(s, Route.createFrame());
    const collar = new THREE.Group();
    collar.position.copy(frame.position);
    collar.quaternion.setFromUnitVectors(Y, frame.tangent);

    collar.scale.set(1, 0.82, 1); // anéis um pouco mais estreitos, como na referência

    const main = new THREE.Mesh(
      band(radius, [[-0.004, -0.075], [0.026, -0.068], [0.034, -0.052], [0.034, -0.012],
        [0.022, -0.006], [0.022, 0.006], [0.034, 0.012], [0.034, 0.052], [0.026, 0.068], [-0.004, 0.075]]),
      materials.orange,
    );
    collar.add(main);

    for (const dir of [-1, 1]) {
      const flange = new THREE.Mesh(
        band(radius, [[-0.004, -0.032], [0.014, -0.025], [0.016, 0.025], [-0.004, 0.032]]),
        materials.ringSteel,
      );
      flange.position.y = dir * 0.108;
      collar.add(flange);
    }

    // Filete luminoso no sulco central
    const seamMaterial = new THREE.MeshBasicMaterial({ color: 0xffa466, toneMapped: true });
    seamMaterial.color.multiplyScalar(1.6);
    const seam = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.023, 0.0045, 6, 80), seamMaterial);
    seam.rotation.x = Math.PI / 2;
    collar.add(seam);
    pulses.push({ material: seamMaterial, property: 'color', base: seamMaterial.color.clone(), amount: 0.35, phase, speed: 1.4 });

    [main, ...collar.children].forEach((m) => { m.castShadow = true; });
    group.add(collar);

    // Pontos de luz sobre o anel, voltados para a câmara
    for (const angle of [0.18, 0.72]) {
      const ledMaterial = new THREE.MeshBasicMaterial({ color: led });
      ledMaterial.color.multiplyScalar(3);
      const dot = new THREE.Mesh(ledGeometry, ledMaterial);
      dot.position
        .copy(frame.position)
        .addScaledVector(frame.up, Math.cos(angle) * (radius + 0.036))
        .addScaledVector(frame.side, Math.sin(angle) * (radius + 0.036));
      group.add(dot);
      pulses.push({ material: ledMaterial, property: 'color', base: ledMaterial.color.clone(), amount: 0.55, phase: phase + angle * 4, speed: 1.8 });
    }

    return frame;
  }

  /** Variações luminosas suaves, sem criar objetos por frame. */
  function update(time) {
    for (const p of pulses) {
      const wave = Math.sin(time * p.speed + p.phase) * 0.7 + Math.sin(time * p.speed * 0.43 + p.phase * 2.1) * 0.3;
      const k = 1 + wave * p.amount;
      if (p.property === 'color') p.material.color.copy(p.base).multiplyScalar(k);
      else p.material.opacity = p.base * k;
    }
  }

  return { group, addCollar, addGlow, update };
}
