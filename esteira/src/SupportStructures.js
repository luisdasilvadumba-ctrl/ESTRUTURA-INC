/** Suportes verticais discretos, da estrutura até ao chão. */
import * as THREE from 'three';
import { BELT } from './config.js';
import { Route } from './ConveyorPath.js';
import { PIPE_RADIUS } from './MetallicPipes.js';

export function createSupportStructures(routes, materials) {
  const group = new THREE.Group();
  group.name = 'SupportStructures';

  // Geometrias unitárias partilhadas
  const column = new THREE.CylinderGeometry(1, 1, 1, 24);
  const foot = new THREE.CylinderGeometry(0.72, 1, 1, 32);
  const box = new THREE.BoxGeometry(1, 1, 1);

  const add = (geometry, material, position, scale) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.scale.copy(scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const v = (x, y, z) => new THREE.Vector3(x, y, z);

  function post(x, z, top, radius) {
    add(column, materials.support, v(x, top / 2, z), v(radius, top, radius));
    add(foot, materials.support, v(x, 0.03, z), v(radius * 2.4, 0.06, radius * 2.4));
    add(column, materials.ringSteel, v(x, 0.075, z), v(radius * 1.22, 0.03, radius * 1.22));
    add(column, materials.ringSteel, v(x, top - 0.09, z), v(radius * 1.18, 0.035, radius * 1.18));
  }

  // Correia: poste + travessa orientada com o percurso
  // (nas pontas penumbrosas não há suportes: pareceriam peças soltas)
  for (const [u, vv] of [[1158, 441], [1573, 419]]) {
    const route = routes.belt;
    const f = route.frameAt(route.distanceAt(u, vv), Route.createFrame());
    const top = f.position.y - BELT.depth - 0.07;
    post(f.position.x, f.position.z, top, 0.105);
    const bar = add(box, materials.support, v(f.position.x, top + 0.035, f.position.z), v(BELT.halfWidth * 1.8, 0.075, 0.24));
    bar.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(f.side.clone().negate(), f.up, f.tangent),
    );
  }

  // Tubo sinuoso: postes finos
  const loop = routes.loop;
  for (const [u, vv] of [[1096, 336], [1254, 210], [1519, 262], [1520, 600]]) {
    const f = loop.frameAt(loop.distanceAt(u, vv), Route.createFrame());
    post(f.position.x, f.position.z, f.position.y - PIPE_RADIUS.loop + 0.02, 0.07);
  }

  // Tubo superior: um apoio sob o primeiro anel, que desce para a penumbra
  const express = routes.express;
  const f = express.frameAt(express.distanceAt(1056, 648), Route.createFrame());
  post(f.position.x, f.position.z, f.position.y - PIPE_RADIUS.express + 0.01, 0.075);

  return { group };
}
