/** Estrutura principal da esteira: superfície, rebordos metálicos, saias e base. */
import * as THREE from 'three';
import { BELT } from './config.js';
import { flatProfile, sweep } from './geometry/sweep.js';
import { createConveyorSurface } from './ConveyorSurface.js';

const mirror = (points) => points.map(([x, y]) => [-x, y]).reverse();

export function createConveyorBelt(route, materials, textures) {
  const group = new THREE.Group();
  group.name = 'ConveyorBelt';

  const { halfWidth: W, surfaceHalfWidth: S, depth: D } = BELT;

  // Perfis do lado direito; o esquerdo é o espelho.
  const rail = [
    [S, -0.004], [S + 0.006, 0.026], [S + 0.018, 0.038],
    [W - 0.018, 0.038], [W - 0.004, 0.027], [W, 0.004],
  ];
  const skirt = [[W, 0.004], [W, -0.034], [W - 0.022, -0.048], [W - 0.022, -D + 0.034], [W - 0.012, -D + 0.026]];
  const lip = [[W - 0.012, -D + 0.026], [W - 0.012, -D + 0.008], [W - 0.034, -D]];
  const belly = [[W - 0.034, -D], [-(W - 0.034), -D]];

  const parts = [
    [flatProfile(rail), materials.beltRail],
    [flatProfile(mirror(rail)), materials.beltRail],
    [flatProfile(skirt), materials.beltSkirt],
    [flatProfile(mirror(skirt)), materials.beltSkirt],
    [flatProfile(lip), materials.beltRail],
    [flatProfile(mirror(lip)), materials.beltRail],
    [flatProfile(belly), materials.beltBelly],
  ];

  for (const [profile, material] of parts) {
    const mesh = new THREE.Mesh(sweep(route, profile, { step: 0.07, vPeriod: 3 }), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Filete de luz muito discreto no topo de cada rebordo, para recortar o contorno
  const trim = [[S + 0.027, 0.0395], [S + 0.037, 0.0395]];
  for (const profile of [trim, mirror(trim)]) {
    group.add(new THREE.Mesh(sweep(route, flatProfile(profile), { step: 0.07 }), materials.beltTrim));
  }

  const surface = createConveyorSurface(route, materials, textures);
  group.add(surface.mesh);

  return { group, update: surface.update };
}
