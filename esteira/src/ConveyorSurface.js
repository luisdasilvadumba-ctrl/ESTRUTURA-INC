/** Superfície transportadora preta com ranhuras, que corre à velocidade dos cubos. */
import * as THREE from 'three';
import { BELT } from './config.js';
import { flatProfile, sweep } from './geometry/sweep.js';

export function createConveyorSurface(route, materials, textures) {
  const w = BELT.surfaceHalfWidth;
  const geometry = sweep(route, flatProfile([[-w, 0], [w, 0]]), {
    step: 0.06,
    vPeriod: BELT.texturePeriod,
  });
  const mesh = new THREE.Mesh(geometry, materials.beltSurface);
  mesh.name = 'ConveyorSurface';
  mesh.receiveShadow = true;

  return {
    mesh,
    update(time) {
      const offset = -((time * BELT.speed) / BELT.texturePeriod) % 1;
      textures.normalMap.offset.y = offset;
      textures.shadeMap.offset.y = offset;
    },
  };
}
