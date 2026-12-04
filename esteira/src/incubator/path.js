/**
 * Percursos planos feitos de rectas e arcos, parametrizados pelo comprimento.
 * Sem dependência do Three.js (testável isoladamente), mas com a interface que
 * `geometry/sweep.js` espera: `length`, `frameAt` e `fadeAt`.
 */

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const scale = (a, k) => [a[0] * k, a[1] * k];
const unit = (a) => scale(a, 1 / (Math.hypot(a[0], a[1]) || 1));

function line(from, to) {
  const d = sub(to, from);
  const length = Math.hypot(d[0], d[1]);
  const t = unit(d);
  return {
    length,
    at(s, out) {
      out.x = from[0] + t[0] * s;
      out.z = from[1] + t[1] * s;
      out.tx = t[0];
      out.tz = t[1];
      return out;
    },
  };
}

function arc(center, radius, startAngle, sweepAngle) {
  const length = Math.abs(sweepAngle) * radius;
  const sign = Math.sign(sweepAngle);
  return {
    length,
    at(s, out) {
      const a = startAngle + (sign * s) / radius;
      out.x = center[0] + Math.cos(a) * radius;
      out.z = center[1] + Math.sin(a) * radius;
      out.tx = -Math.sin(a) * sign;
      out.tz = Math.cos(a) * sign;
      return out;
    },
  };
}

/** Pontos de tangência e arco que arredondam o vértice `v` entre `a` e `b`. */
function fillet(a, v, b, radius) {
  const inDir = unit(sub(v, a));
  const outDir = unit(sub(b, v));
  const turn = Math.atan2(
    inDir[0] * outDir[1] - inDir[1] * outDir[0],
    inDir[0] * outDir[0] + inDir[1] * outDir[1],
  );
  const cut = radius * Math.tan(Math.abs(turn) / 2);
  const start = sub(v, scale(inDir, cut));
  const end = add(v, scale(outDir, cut));
  const side = Math.sign(turn);
  const center = add(start, scale([-inDir[1] * side, inDir[0] * side], radius));
  const startAngle = Math.atan2(start[1] - center[1], start[0] - center[0]);
  return { start, end, segment: arc(center, radius, startAngle, turn) };
}

export class Path {
  /**
   * @param {number[][]} points  vértices [x, z]
   * @param {object} options
   *   radius   raio dos cantos
   *   closed   circuito fechado (começa à saída do primeiro canto)
   *   height   altura constante (y)
   *   fadeIn   comprimento de aparecimento no início
   *   fadeOut  comprimento de desaparecimento no fim
   */
  constructor(points, { radius = 0, closed = false, height = 0, fadeIn = 0, fadeOut = 0 } = {}) {
    this.closed = closed;
    this.height = height;
    this.fadeInLength = fadeIn;
    this.fadeOutLength = fadeOut;
    const segments = [];
    const n = points.length;

    if (closed) {
      const corners = points.map((v, i) => fillet(points[(i - 1 + n) % n], v, points[(i + 1) % n], radius));
      for (let i = 0; i < n; i++) {
        const next = corners[(i + 1) % n];
        segments.push(line(corners[i].end, next.start), next.segment);
      }
    } else {
      let cursor = points[0];
      for (let i = 1; i < n - 1; i++) {
        const corner = fillet(points[i - 1], points[i], points[i + 1], radius);
        if (radius > 0) {
          segments.push(line(cursor, corner.start), corner.segment);
          cursor = corner.end;
        } else {
          segments.push(line(cursor, points[i]));
          cursor = points[i];
        }
      }
      segments.push(line(cursor, points[n - 1]));
    }

    this.segments = segments.filter((segment) => segment.length > 1e-6);
    this.length = this.segments.reduce((sum, segment) => sum + segment.length, 0);
  }

  wrap(s) {
    if (!this.closed) return Math.min(this.length, Math.max(0, s));
    return ((s % this.length) + this.length) % this.length;
  }

  /**
   * @param {number} s
   * @param {object} [out]  objeto reutilizado (evita lixo em cada frame)
   * @returns {{x:number, z:number, tx:number, tz:number}}
   */
  sample(s, out = {}) {
    let rest = this.wrap(s);
    const { segments } = this;
    for (let i = 0; i < segments.length; i++) {
      if (rest <= segments[i].length) return segments[i].at(rest, out);
      rest -= segments[i].length;
    }
    const last = segments[segments.length - 1];
    return last.at(last.length, out);
  }

  /** Distância ao longo do percurso do ponto mais próximo de (x, z). */
  closest(x, z, step = 0.01) {
    let best = 0;
    let bestError = Infinity;
    const count = Math.ceil(this.length / step);
    for (let i = 0; i <= count; i++) {
      const s = (i / count) * this.length;
      const p = this.sample(s);
      const error = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (error < bestError) {
        bestError = error;
        best = s;
      }
    }
    return best;
  }

  /** Referencial (posição, tangente, lado, cima) escrito em vectores existentes. */
  frameAt(s, frame) {
    const p = this.sample(s);
    frame.position.set(p.x, this.height, p.z);
    frame.tangent.set(p.tx, 0, p.tz);
    frame.side.set(-p.tz, 0, p.tx);
    frame.up.set(0, 1, 0);
    return frame;
  }

  fadeAt(s) {
    const smooth = (t) => {
      const x = Math.min(1, Math.max(0, t));
      return x * x * (3 - 2 * x);
    };
    let fade = 1;
    if (this.fadeInLength) fade *= smooth(s / this.fadeInLength);
    if (this.fadeOutLength) fade *= smooth((this.length - s) / this.fadeOutLength);
    return fade;
  }
}
