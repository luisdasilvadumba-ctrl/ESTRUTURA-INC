/**
 * Movimento das caixas num circuito fechado, sem dependências gráficas.
 *
 * Regras: ninguém ultrapassa ninguém, mantém-se uma distância mínima, cada caixa
 * pára antes de cada estação durante o tempo ditado pelo estado do projeto e os
 * projetos em espera saem da linha. A simulação só trata de posições: nunca
 * altera a etapa, o estado ou o progresso de um projeto.
 */

const mod = (value, length) => ((value % length) + length) % length;

/**
 * @param {object} config
 *   length        comprimento do circuito
 *   stops         [{ stage, s }] pontos de paragem
 *   speed, acceleration, minGap, dwell, defaultDwell, parkedStatus
 */
export function createSimulation(config) {
  const {
    length, speed, acceleration, minGap, dwell = {}, defaultDwell = 1.5, parkedStatus = 'em-espera',
  } = config;
  const stops = [...config.stops].sort((a, b) => a.s - b.s);
  /** acima disto a linha ficaria entupida; os restantes ficam só nas listas */
  const capacity = Math.max(1, Math.floor(length / (minGap * 2.2)));

  const items = new Map();
  /** ids na linha, por ordem cíclica (o seguinte no array vai à frente) */
  let line = [];
  let parked = [];
  let hidden = [];
  const start = new Float64Array(capacity);

  const dwellFor = (status) => dwell[status] ?? defaultDwell;

  function nextStopIndex(s) {
    let best = 0;
    let bestDistance = Infinity;
    stops.forEach((stop, i) => {
      const distance = mod(stop.s - s, length) || length;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    });
    return best;
  }

  const createItem = (project, s) => ({
    id: project.id,
    status: project.status,
    s,
    v: 0,
    state: 'moving',
    stage: null,
    timer: 0,
    next: nextStopIndex(s),
    held: false,
  });

  /** Meio do maior espaço livre da linha. */
  function freeSlot() {
    if (!line.length) return { s: stops.length ? mod(stops[0].s - minGap, length) : 0, index: 0 };
    let best = { size: -1, s: 0, index: 0 };
    line.forEach((id, i) => {
      const from = items.get(id).s;
      const to = items.get(line[(i + 1) % line.length]).s;
      const size = line.length === 1 ? length : mod(to - from, length);
      if (size > best.size) best = { size, s: mod(from + size / 2, length), index: i + 1 };
    });
    return best;
  }

  /** Ajusta a simulação à lista de projetos, preservando quem já circulava. */
  function sync(projects) {
    const wanted = new Map(projects.map((p) => [p.id, p]));
    const active = projects.filter((p) => p.status !== parkedStatus);
    parked = projects.filter((p) => p.status === parkedStatus).map((p) => p.id);

    line = line.filter((id) => wanted.has(id) && wanted.get(id).status !== parkedStatus);
    for (const id of [...items.keys()]) if (!line.includes(id)) items.delete(id);
    line.forEach((id) => { items.get(id).status = wanted.get(id).status; });
    while (line.length > capacity) items.delete(line.pop());

    const newcomers = active.filter((p) => !items.has(p.id));
    const room = Math.max(0, capacity - line.length);
    const adding = newcomers.slice(0, room);
    hidden = newcomers.slice(room).map((p) => p.id);

    if (!line.length) {
      // Arranque: caixas distribuídas por igual, cada uma antes de uma zona livre.
      const spacing = length / Math.max(1, adding.length);
      adding.forEach((project, i) => {
        const s = mod((stops[0]?.s ?? 0) + i * spacing - minGap * 0.5, length);
        items.set(project.id, createItem(project, s));
        line.push(project.id);
      });
    } else {
      adding.forEach((project) => {
        const slot = freeSlot();
        items.set(project.id, createItem(project, slot.s));
        line.splice(slot.index, 0, project.id);
      });
    }
  }

  function step(dt) {
    if (!(dt > 0)) return;
    const count = line.length;
    // As posições do início do passo valem para todos: quem vai à frente só avança,
    // por isso a folga calculada nunca é optimista.
    for (let i = 0; i < count; i++) start[i] = items.get(line[i]).s;

    for (let i = 0; i < count; i++) {
      const item = items.get(line[i]);
      if (item.held) {
        item.v = 0;
        continue;
      }
      if (item.state === 'processing') {
        item.timer -= dt;
        item.v = 0;
        if (item.timer > 0) continue;
        item.state = 'moving';
        item.stage = null;
        item.next = (item.next + 1) % stops.length;
        continue;
      }

      const gap = count > 1 ? mod(start[(i + 1) % count] - start[i], length) - minGap : Infinity;
      const stop = stops[item.next];
      const toStop = stop ? mod(stop.s - item.s, length) : Infinity;
      const limit = Math.max(0, Math.min(gap, toStop));
      const target = Math.min(speed, Math.sqrt(2 * acceleration * limit));
      item.v = target > item.v ? Math.min(target, item.v + acceleration * dt) : target;
      const move = Math.min(item.v * dt, limit);
      item.s = mod(item.s + move, length);
      item.state = item.v < 0.02 && gap <= toStop ? 'waiting' : 'moving';

      if (stop && toStop - move < 0.004) {
        item.s = stop.s;
        item.v = 0;
        item.state = 'processing';
        item.stage = stop.stage;
        item.timer = dwellFor(item.status);
      }
    }
  }

  return {
    sync,
    step,
    capacity,
    get: (id) => items.get(id) ?? null,
    /** caixas na linha */
    line: () => line,
    parked: () => parked,
    hidden: () => hidden,
    /** segura uma caixa (cursor em cima); o processamento fica suspenso */
    setHold(id, held) {
      const item = items.get(id);
      if (item) item.held = held;
    },
    /** fases cuja estação está a processar uma caixa neste instante */
    isProcessing(stage) {
      for (let i = 0; i < line.length; i++) {
        const item = items.get(line[i]);
        if (item.state === 'processing' && item.stage === stage) return true;
      }
      return false;
    },
  };
}
