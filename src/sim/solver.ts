import type { WaterState } from './types';
import { KEY_LEVEL_QUANTUM, Network } from './water';

/**
 * Breadth-first search over gate toggles on settled states.
 *
 * Rules mirrored from the game:
 * - Only the active beat's gates can be toggled; every toggle is followed by a full settle.
 * - Once a beat is solved it is banked: its gates rest where they are, and the next beat begins.
 *   So solved states are terminal for that beat's search.
 * - States whose levels agree to within KEY_LEVEL_QUANTUM are the same state (see Network.key).
 */

export interface Edge {
  /** Connection index of the toggled gate. */
  gate: number;
  to: number;
}

export interface StateNode {
  key: string;
  state: WaterState;
  depth: number;
  solved: boolean;
  /** Whether this node's moves were explored (false at the search frontier when truncated). */
  expanded: boolean;
  /** Number of distinct shortest move sequences from the root to this node. */
  paths: number;
  parent: number;
  parentGate: number;
  edges: Edge[];
}

export interface BeatGraph {
  beat: number;
  nodes: StateNode[];
  /** Highest level each basin reaches during any flow in this graph. */
  maxLevels: number[];
  truncated: boolean;
}

export interface ExploreOptions {
  maxStates?: number;
  /** Stop at the first solved layer (enough for hints; skips soft-lock analysis). */
  stopAtFirstSolution?: boolean;
}

export const DEFAULT_MAX_STATES = 600000;

/** Explore every settled state reachable from `start` while `beat` is active. */
export function exploreBeat(net: Network, beat: number, start: WaterState, opts: ExploreOptions = {}): BeatGraph {
  const maxStates = opts.maxStates ?? DEFAULT_MAX_STATES;
  const gates = net.spec.beats[beat].gates.map((id) => net.conn(id));
  const index = new Map<string, number>();
  const nodes: StateNode[] = [];
  const maxLevels = net.levels(start);
  const root = net.settle(start);
  const add = (state: WaterState, depth: number, parent: number, gate: number): number => {
    const solved = net.beatSolved(state, beat);
    // The solved bit is part of the key so quantisation can never merge a solved state with an unsolved one.
    const key = (solved ? 'S' : 'U') + net.key(state);
    const existing = index.get(key);
    if (existing !== undefined) return existing;
    const id = nodes.length;
    nodes.push({ key, state, depth, solved, expanded: false, paths: 0, parent, parentGate: gate, edges: [] });
    index.set(key, id);
    return id;
  };
  add(root, 0, -1, -1);
  nodes[0].paths = 1;
  let truncated = false;
  let firstSolvedDepth = Infinity;
  for (let head = 0; head < nodes.length; head++) {
    const node = nodes[head];
    if (node.solved) {
      firstSolvedDepth = Math.min(firstSolvedDepth, node.depth);
      continue;
    }
    if (opts.stopAtFirstSolution && node.depth >= firstSolvedDepth) break;
    if (nodes.length >= maxStates) {
      truncated = true;
      break;
    }
    for (const g of gates) {
      const result = net.simulate(net.withToggled(node.state, g));
      for (let i = 0; i < maxLevels.length; i++) if (result.maxLevels[i] > maxLevels[i]) maxLevels[i] = result.maxLevels[i];
      const before = nodes.length;
      const to = add(result.final, node.depth + 1, head, g);
      node.edges.push({ gate: g, to });
      const target = nodes[to];
      if (to >= before || target.depth === node.depth + 1) target.paths += node.paths;
    }
    node.expanded = true;
  }
  return { beat, nodes, maxLevels, truncated };
}

/**
 * Per node: can a solved state still be reached? Nodes left unexplored at a truncated frontier count as
 * "maybe", so a node is only reported stuck when that is certain.
 */
export function canReachSolution(graph: BeatGraph): boolean[] {
  const n = graph.nodes.length;
  const reverse: number[][] = Array.from({ length: n }, () => []);
  graph.nodes.forEach((node, i) => node.edges.forEach((e) => reverse[e.to].push(i)));
  const ok = new Array<boolean>(n).fill(false);
  const queue: number[] = [];
  graph.nodes.forEach((node, i) => {
    if (node.solved || !node.expanded) {
      ok[i] = true;
      queue.push(i);
    }
  });
  while (queue.length) {
    const i = queue.pop()!;
    for (const p of reverse[i]) {
      if (!ok[p]) {
        ok[p] = true;
        queue.push(p);
      }
    }
  }
  return ok;
}

/** Gate indices along the BFS tree from the root to a node. */
export function pathTo(graph: BeatGraph, node: number): number[] {
  const path: number[] = [];
  for (let i = node; graph.nodes[i].parent >= 0; i = graph.nodes[i].parent) path.push(graph.nodes[i].parentGate);
  return path.reverse();
}

/** "open quay-sea", "close quay-sea", ... for a list of toggles from a starting state. */
export function describeMoves(net: Network, start: WaterState, gates: number[]): string[] {
  const open = start.open.slice();
  return gates.map((g) => {
    const word = open[g] ? 'close' : 'open';
    open[g] = !open[g];
    return `${word} ${net.connections[g].id}`;
  });
}

export interface FatalMove {
  /** The shortest way to reach the first stuck state, ending with the move that makes it stuck. */
  moves: string[];
  depth: number;
}

export interface BeatAnalysis {
  beat: number;
  solvable: boolean;
  minMoves: number;
  /** Distinct shortest move sequences. */
  shortestSolutions: number;
  /** Distinct solved settled states (different ways the beat can end). */
  solvedStates: number;
  /** One shortest solution, as gate ids with the action taken. */
  example: string[];
  statesExplored: number;
  /** Unsolved states from which the beat can certainly no longer be solved. */
  softLockCount: number;
  /**
   * Moves that turn a solvable state into a stuck one, found from solvable states on the BFS tree,
   * shallowest first. These are the mistakes worth reviewing.
   */
  fatalMoves: FatalMove[];
  /** Of the first moves available, how many are immediately fatal. */
  fatalFirstMoves: number;
  firstMoves: number;
  maxLevels: number[];
  truncated: boolean;
  solvedNodes: StateNode[];
}

export function analyseBeat(net: Network, beat: number, start: WaterState, opts: ExploreOptions = {}): BeatAnalysis {
  const graph = exploreBeat(net, beat, start, opts);
  const nodes = graph.nodes;
  const root = nodes[0].state;
  const solved = nodes.map((n, i) => (n.solved ? i : -1)).filter((i) => i >= 0);
  const minMoves = solved.length ? Math.min(...solved.map((i) => nodes[i].depth)) : Infinity;
  const shortest = solved.filter((i) => nodes[i].depth === minMoves);
  const ok = canReachSolution(graph);
  // Fatal moves: edges from a solvable node to a stuck node. Report the shallowest distinct ones.
  const fatal: FatalMove[] = [];
  const seenFatal = new Set<string>();
  let softLockCount = 0;
  for (let i = 0; i < nodes.length; i++) if (!ok[i]) softLockCount++;
  for (let i = 0; i < nodes.length && fatal.length < 12; i++) {
    if (!ok[i] || !nodes[i].expanded) continue;
    for (const e of nodes[i].edges) {
      if (ok[e.to]) continue;
      const moves = describeMoves(net, root, [...pathTo(graph, i), e.gate]);
      const sig = moves.join(' → ');
      if (seenFatal.has(sig)) continue;
      seenFatal.add(sig);
      fatal.push({ moves, depth: moves.length });
      if (fatal.length >= 12) break;
    }
  }
  const rootEdges = nodes[0].edges;
  return {
    beat,
    solvable: solved.length > 0,
    minMoves,
    shortestSolutions: shortest.reduce((s, i) => s + nodes[i].paths, 0),
    solvedStates: solved.length,
    example: shortest.length ? describeMoves(net, root, pathTo(graph, shortest[0])) : [],
    statesExplored: nodes.length,
    softLockCount,
    fatalMoves: fatal,
    fatalFirstMoves: rootEdges.filter((e) => !ok[e.to]).length,
    firstMoves: rootEdges.length,
    maxLevels: graph.maxLevels,
    truncated: graph.truncated,
    solvedNodes: solved.map((i) => nodes[i]),
  };
}

export interface HintResult {
  /** Gate (connection index) to shimmer, or -1. */
  gate: number;
  /** True when the beat can no longer be solved from here: suggest rewinding instead. */
  stuck: boolean;
  /** Moves remaining on the shortest solution from here. */
  movesLeft: number;
}

/**
 * The one gate that lies on a shortest solution from the current state.
 * When several first moves are equally short, prefer the one with the most shortest continuations,
 * then the earliest in the beat's gate list, so the hint is stable.
 */
export function hint(net: Network, beat: number, state: WaterState, maxStates = 30000): HintResult {
  if (net.beatSolved(state, beat)) return { gate: -1, stuck: false, movesLeft: 0 };
  const graph = exploreBeat(net, beat, state, { maxStates, stopAtFirstSolution: true });
  const solved = graph.nodes.map((n, i) => (n.solved ? i : -1)).filter((i) => i >= 0);
  if (!solved.length) return { gate: -1, stuck: !graph.truncated, movesLeft: Infinity };
  const best = Math.min(...solved.map((i) => graph.nodes[i].depth));
  // Count shortest solutions per first move.
  const score = new Map<number, number>();
  for (const i of solved) {
    if (graph.nodes[i].depth !== best) continue;
    const first = pathTo(graph, i)[0];
    score.set(first, (score.get(first) ?? 0) + graph.nodes[i].paths);
  }
  const order = net.spec.beats[beat].gates.map((id) => net.conn(id));
  let gate = -1;
  let top = 0;
  for (const g of order) {
    const s = score.get(g) ?? 0;
    if (s > top) {
      top = s;
      gate = g;
    }
  }
  return { gate, stuck: false, movesLeft: best };
}

export interface DistrictReport {
  puzzle: string;
  beats: BeatReport[];
  flags: string[];
  maxLevels: { id: string; max: number; rim: number }[];
}

export interface BeatReport {
  beat: number;
  id: string;
  tutorial: boolean;
  entryStates: number;
  solvableFromAllEntries: boolean;
  minMoves: [number, number];
  shortestSolutions: [number, number];
  solvedStates: number;
  example: string[];
  statesExplored: number;
  softLockCount: number;
  fatalMoves: FatalMove[];
  fatalFirstMoves: number;
  firstMoves: number;
  flags: string[];
}

/**
 * Analyse a whole district: beat 0 from the initial state, then every later beat from every distinct state
 * in which the previous beat could have ended. Also checks rims (overflow) and that banked streets stay dry.
 */
export function analyseDistrict(net: Network, opts: { maxEntries?: number; maxStates?: number } = {}): DistrictReport {
  const maxEntries = opts.maxEntries ?? 16;
  const flags: string[] = [];
  const beats: BeatReport[] = [];
  const initial = net.initialState();
  if (!net.isSteady(initial)) flags.push('initial state is not steady: water moves before the player does anything');
  for (const b of net.basins) {
    if (b.kind !== 'sea' && b.initialLevel > b.rim + 1e-9) flags.push(`basin ${b.id} starts above its rim`);
  }
  let entries: WaterState[] = [net.settle(initial)];
  const overallMax = net.levels(initial);
  for (let beat = 0; beat < net.spec.beats.length; beat++) {
    const spec = net.spec.beats[beat];
    const beatFlags: string[] = [];
    const analyses = entries.map((e) => analyseBeat(net, beat, e, { maxStates: opts.maxStates }));
    const solvable = analyses.filter((a) => a.solvable);
    const min = solvable.length ? Math.min(...solvable.map((a) => a.minMoves)) : Infinity;
    const max = solvable.length ? Math.max(...solvable.map((a) => a.minMoves)) : Infinity;
    const sols = solvable.map((a) => a.shortestSolutions);
    const allSolvable = solvable.length === analyses.length;
    if (!solvable.length) beatFlags.push('UNSOLVABLE');
    else if (!allSolvable) beatFlags.push(`UNSOLVABLE from ${analyses.length - solvable.length} of ${analyses.length} entry states`);
    if (min < 3 && !spec.tutorial) beatFlags.push(`TOO TRIVIAL: solvable in ${min} move${min === 1 ? '' : 's'}`);
    const softLockCount = analyses.reduce((s, a) => s + a.softLockCount, 0);
    if (softLockCount > 0) {
      const fatal = analyses.reduce((s, a) => s + a.fatalFirstMoves, 0);
      const first = analyses.reduce((s, a) => s + a.firstMoves, 0);
      beatFlags.push(
        `SOFT-LOCKS: ${softLockCount} reachable stuck state${softLockCount === 1 ? '' : 's'} (rewind is the only way out); ` +
          `${fatal} of ${first} first moves are fatal`,
      );
    }
    if (analyses.some((a) => a.truncated)) beatFlags.push('search truncated: state space larger than the limit (soft-lock count is a lower bound)');
    for (const a of analyses) a.maxLevels.forEach((h, i) => (overallMax[i] = Math.max(overallMax[i], h)));
    // Banked streets (earlier beats) must stay clear through this beat.
    for (let prev = 0; prev < beat; prev++) {
      for (const id of net.spec.beats[prev].streets) {
        const i = net.basin(id);
        if (analyses.some((a) => a.maxLevels[i] > net.floor[i] + 0.011)) beatFlags.push(`street ${id} (banked in an earlier beat) can flood again during this beat`);
      }
    }
    // Next beat's entries: every distinct solved state of this beat, deduplicated by what the next beat can see.
    const next = new Map<string, WaterState>();
    const nextBeat = beat + 1 < net.spec.beats.length ? beat + 1 : -1;
    for (const a of analyses) {
      for (const n of a.solvedNodes) next.set(nextBeat >= 0 ? relevantKey(net, nextBeat, n.state) : n.key, n.state);
    }
    let entryList = [...next.values()];
    if (entryList.length > maxEntries) {
      beatFlags.push(`only the first ${maxEntries} of ${entryList.length} distinct end states were carried into the next beat`);
      entryList = entryList.slice(0, maxEntries);
    }
    const best = solvable.slice().sort((x, y) => x.minMoves - y.minMoves)[0];
    beats.push({
      beat,
      id: spec.id,
      tutorial: !!spec.tutorial,
      entryStates: entries.length,
      solvableFromAllEntries: allSolvable,
      minMoves: [min, max],
      shortestSolutions: sols.length ? [Math.min(...sols), Math.max(...sols)] : [0, 0],
      solvedStates: next.size,
      example: best ? best.example : [],
      statesExplored: analyses.reduce((s, a) => s + a.statesExplored, 0),
      softLockCount,
      fatalMoves: (best ?? analyses[0]).fatalMoves,
      fatalFirstMoves: analyses.reduce((s, a) => s + a.fatalFirstMoves, 0),
      firstMoves: analyses.reduce((s, a) => s + a.firstMoves, 0),
      flags: beatFlags,
    });
    flags.push(...beatFlags.map((f) => `${spec.id}: ${f}`));
    entries = entryList;
    if (!entries.length) break;
  }
  const maxLevels: DistrictReport['maxLevels'] = [];
  net.basins.forEach((b, i) => {
    if (b.kind === 'sea') return;
    maxLevels.push({ id: b.id, max: overallMax[i], rim: b.rim });
    if (overallMax[i] > b.rim + 1e-6) flags.push(`OVERFLOW: basin ${b.id} reaches ${overallMax[i].toFixed(3)} but its rim is ${b.rim}`);
  });
  return { puzzle: net.spec.id, beats, flags, maxLevels };
}

/**
 * The basins a beat can possibly exchange water with: everything joined to its streets by connections that are
 * open (weirs, resting gates) or that the beat's player controls. Basins outside can never be touched.
 */
export function beatComponent(net: Network, beat: number, state: WaterState): Set<number> {
  const controlled = new Set(net.spec.beats[beat].gates.map((id) => net.conn(id)));
  const seen = new Set<number>(net.spec.beats[beat].streets.map((id) => net.basin(id)));
  const stack = [...seen];
  while (stack.length) {
    const i = stack.pop()!;
    if (net.isSea[i]) continue; // the sea is a fixed boundary: it does not carry influence onwards
    for (let c = 0; c < net.connections.length; c++) {
      if (!state.open[c] && !controlled.has(c)) continue;
      const a = net.ends[c * 2];
      const b = net.ends[c * 2 + 1];
      const other = a === i ? b : b === i ? a : -1;
      if (other >= 0 && !seen.has(other)) {
        seen.add(other);
        stack.push(other);
      }
    }
  }
  return seen;
}

/** A key that only distinguishes states the given beat could tell apart. */
export function relevantKey(net: Network, beat: number, state: WaterState): string {
  const comp = beatComponent(net, beat, state);
  let k = '';
  for (const i of [...comp].sort((x, y) => x - y)) {
    if (!net.isSea[i]) k += i + ':' + Math.round(state.volumes[i] / net.area[i] / KEY_LEVEL_QUANTUM) + ',';
  }
  k += '|';
  for (let c = 0; c < net.connections.length; c++) {
    if (comp.has(net.ends[c * 2]) || comp.has(net.ends[c * 2 + 1])) k += state.open[c] ? '1' : '0';
  }
  return k;
}
