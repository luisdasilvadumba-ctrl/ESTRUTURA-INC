/**
 * Luz clara e gráfica: principal vinda de trás (sombras azuis para a frente),
 * lateral forte nas faces da esquerda, enchimento frontal e um chão que devolve azul.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PALETTE } from './config.js?v=7';

/** Estúdio usado só pelos interiores das estações. */
export function createInteriorEnvironment(renderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0xd9dee6);
  const plane = new THREE.PlaneGeometry(1, 1);
  const panel = (color, intensity, [x, y, z], width, height) => {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    material.color.multiplyScalar(intensity);
    const mesh = new THREE.Mesh(plane, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, 1);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };
  panel(0xffffff, 2.2, [-6, 8, 1], 6, 4);
  panel(0xffffff, 1.4, [2, 9, -3], 10, 1.4);
  panel(PALETTE.blue, 0.9, [9, 3, -6], 5, 2);
  panel(0xffffff, 1.1, [0, 2, 10], 14, 3);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, 0.03);
  pmrem.dispose();
  plane.dispose();
  studio.traverse((object) => object.material?.dispose());
  return target;
}

export function createLighting(scene, renderer, { shadowMap }) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.3;

  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(-0.5, 15, -16.5);
  key.target.position.set(0, 0, -1.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(shadowMap);
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 12, bottom: -12, near: 1, far: 42 });
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 6;
  key.shadow.intensity = 0.5;

  const side = new THREE.DirectionalLight(0xeef4ff, 1.5);
  side.position.set(-10, 1.6, 0.3);
  const front = new THREE.DirectionalLight(0xd4e4ff, 0.5);
  front.position.set(1, 3, 10);
  scene.add(key, key.target, side, front, new THREE.HemisphereLight(0xffffff, 0xa9c9ff, 1.15));
  return {
    dispose() {
      environment.dispose();
      key.shadow.dispose();
    },
  };
}
