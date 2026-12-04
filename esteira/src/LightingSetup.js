/**
 * Iluminação cinematográfica: um estúdio virtual para os reflexos (sem HDR
 * externo), três luzes direcionais e quatro apontamentos junto aos anéis.
 * Só a luz principal projeta sombras, calculadas uma única vez.
 */
import * as THREE from 'three';

function createStudioEnvironment(renderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x020203);
  const plane = new THREE.PlaneGeometry(1, 1);

  /** Painel luminoso virado para o centro. */
  const panel = (color, intensity, [x, y, z], width, height) => {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    material.color.multiplyScalar(intensity);
    const mesh = new THREE.Mesh(plane, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, 1);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };

  panel(0xffffff, 2.2, [-3, 9, -2], 9, 2.2); // faixa principal no alto
  panel(0xdfe8ff, 1.1, [2, 7, 5], 10, 0.7); // filete frontal
  panel(0x5d86ff, 2.4, [9, 3.5, -5], 5, 2.6); // azul, atrás à direita
  panel(0xff8f4d, 1.9, [-10, 2, 1], 2.4, 3.2); // quente, à esquerda
  panel(0xcfd6e6, 0.8, [-2, 2.2, -10], 12, 0.8); // horizonte
  panel(0x8d97ab, 0.22, [0, 1.2, 10], 14, 2.4); // preenchimento suave
  panel(0x3a2418, 0.5, [8, -1, 6], 6, 2);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, 0.025);
  pmrem.dispose();
  plane.dispose();
  studio.traverse((o) => o.material?.dispose());
  return target;
}

export function createLighting(scene, renderer, anchors, { shadowMap }) {
  const environment = createStudioEnvironment(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.85;

  const group = new THREE.Group();
  group.name = 'LightingSetup';

  group.add(new THREE.HemisphereLight(0x39435a, 0x030303, 0.5));

  const key = new THREE.DirectionalLight(0xe6ecff, 1.5);
  key.position.set(-4, 10, 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowMap, shadowMap);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 2, far: 24 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 4;
  group.add(key);

  const rim = new THREE.DirectionalLight(0x6f98ff, 1.35);
  rim.position.set(6, 4.5, -7);
  group.add(rim);

  const warm = new THREE.DirectionalLight(0xffa86c, 0.45);
  warm.position.set(-8, 2.5, -1);
  group.add(warm);

  const accents = [
    [anchors.warmLeft, 0xff9348, 4.2, 3.4],
    [anchors.front, 0xffdcbc, 3.4, 3.2],
    [anchors.blueTop, 0x5b8cff, 5.5, 4.2],
    [anchors.warmLow, 0xff8a45, 2.2, 2.6],
  ].map(([position, color, intensity, distance], i) => {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.copy(position);
    light.userData = { base: intensity, phase: i * 1.9 };
    group.add(light);
    return light;
  });

  scene.add(group);

  return {
    update(time) {
      for (let i = 0; i < accents.length; i++) {
        const { base, phase } = accents[i].userData;
        accents[i].intensity = base * (1 + 0.09 * Math.sin(time * 1.15 + phase));
      }
    },
    dispose() {
      environment.dispose();
      key.shadow.dispose();
    },
  };
}
