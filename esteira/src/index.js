/**
 * Ponto de entrada do componente.
 *
 *   const esteira = await mountConveyor(elemento, opcoes);
 *   esteira.pause(); esteira.play(); esteira.restart(); esteira.dispose();
 *
 * Se não houver WebGL 2 (ou a cena falhar), mostra uma imagem estática.
 */

const POSTER_URL = new URL('../assets/poster.webp', import.meta.url).href;

function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

function createPoster(container, src) {
  const poster = document.createElement('img');
  poster.src = src;
  poster.alt = '';
  poster.dataset.conveyorFallback = '';
  poster.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#080808;';
  poster.addEventListener('error', () => { poster.style.visibility = 'hidden'; });
  container.appendChild(poster);
  return poster;
}

function fallback(container, src) {
  const poster = createPoster(container, src);
  const noop = () => {};
  return {
    isFallback: true,
    play: noop,
    pause: noop,
    restart: noop,
    getStats: () => null,
    dispose: () => poster.remove(),
  };
}

export async function mountConveyor(container, options = {}) {
  const { poster = POSTER_URL, forceFallback = false } = options;
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.style.backgroundColor = '#080808';

  if (forceFallback || !hasWebGL2()) return fallback(container, poster);

  let overlay = null;
  try {
    const { Scene3D } = await import('./Scene3D.js');
    return new Scene3D(container, {
      ...options,
      onContextLost: () => { overlay ??= createPoster(container, poster); },
      onContextRestored: () => { overlay?.remove(); overlay = null; },
    });
  } catch (error) {
    console.error('[esteira-3d] não foi possível iniciar a cena 3D', error);
    container.querySelector('canvas')?.remove();
    return fallback(container, poster);
  }
}
