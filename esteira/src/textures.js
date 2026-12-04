/** Texturas geradas por código — a cena não depende de nenhum ficheiro externo. */
import * as THREE from 'three';

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  return new THREE.CanvasTexture(canvas);
}

/** Gerador pseudo-aleatório com semente: o resultado é igual em cada carregamento. */
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return (a - 1) / 2147483646;
  };
}

/**
 * Ranhuras da correia: estrias longitudinais finas e juntas transversais
 * discretas (que tornam visível o movimento da superfície).
 */
export function createBeltTextures({ ribs = 22, anisotropy = 8 } = {}) {
  const W = 512;
  const H = 256;
  const heightAt = (x, y) => {
    const u = (((x % W) + W) % W) / W;
    const v = (((y % H) + H) % H) / H;
    const rib = Math.pow(0.5 - 0.5 * Math.cos(u * ribs * Math.PI * 2), 0.6);
    const joint = Math.min(v * 4, (1 - v) * 4);
    const slat = Math.abs(((v * 4) % 1) - 0.5) < 0.07 ? 0.86 : 1;
    return rib * slat * Math.min(1, joint * 6 + 0.35);
  };

  const normal = new Uint8Array(W * H * 4);
  const surface = new Uint8Array(W * H * 4);
  const n = new THREE.Vector3();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      n.set(
        (heightAt(x - 1, y) - heightAt(x + 1, y)) * 2.6,
        (heightAt(x, y - 1) - heightAt(x, y + 1)) * 1.4,
        1,
      ).normalize();
      normal[i] = (n.x * 0.5 + 0.5) * 255;
      normal[i + 1] = (n.y * 0.5 + 0.5) * 255;
      normal[i + 2] = (n.z * 0.5 + 0.5) * 255;
      normal[i + 3] = 255;
      // cristas mais lisas e claras, sulcos mais baços e escuros
      const h = heightAt(x, y);
      const shade = 70 + h * 185;
      surface[i] = surface[i + 1] = surface[i + 2] = shade;
      surface[i + 3] = 255;
    }
  }

  const make = (data, colorSpace) => {
    const texture = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = anisotropy;
    texture.colorSpace = colorSpace;
    texture.needsUpdate = true;
    return texture;
  };

  return {
    normalMap: make(normal, THREE.NoColorSpace),
    shadeMap: make(surface, THREE.SRGBColorSpace),
  };
}

/** Rugosidade de aço escovado: riscos alongados num único sentido. */
export function createBrushedTexture({ alongV = false } = {}) {
  const random = seeded(alongV ? 91 : 37);
  const texture = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = 'rgb(200,200,200)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const shade = 140 + random() * 115;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
      const x = random() * w;
      const y = random() * h;
      const long = 30 + random() * 120;
      if (alongV) ctx.fillRect(x, y, 1, long);
      else ctx.fillRect(x, y, long, 1);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** Mancha radial suave para halos e poças de luz. */
export function createGlowTexture() {
  return canvasTexture(256, 256, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    const stops = [[0, 1], [0.12, 0.72], [0.3, 0.3], [0.55, 0.09], [0.8, 0.02], [1, 0]];
    for (const [at, alpha] of stops) g.addColorStop(at, `rgba(255,255,255,${alpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

/** Setas ténues gravadas num dos segmentos do tubo (u = à volta, v = ao longo). */
export function createChevronTexture() {
  const texture = canvasTexture(128, 512, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 9;
    ctx.lineJoin = 'miter';
    for (let i = 0; i < 4; i++) {
      const y = 70 + i * 105;
      ctx.globalAlpha = 0.35 + i * 0.2;
      ctx.beginPath();
      // ponta da seta no sentido de +v (que no canvas é para cima)
      ctx.moveTo(18, y + 34);
      ctx.lineTo(w / 2, y - 18);
      ctx.lineTo(w - 18, y + 34);
      ctx.stroke();
    }
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
