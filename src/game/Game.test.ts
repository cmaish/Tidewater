import { describe, expect, it } from 'vitest';
import { compileDistrict } from '../data/compile';
import { harbourSteps } from '../data/districts/harbour-steps';
import { Game, type GameEvent } from './Game';

const cd = compileDistrict(harbourSteps);

function run(game: Game, seconds = 30): void {
  for (let t = 0; t < seconds && game.busy; t += 1 / 60) game.update(1 / 60);
}

function solveBeat(game: Game): void {
  let guard = 0;
  while (!game.banking && guard++ < 20) {
    const h = game.hint()!;
    expect(h.stuck).toBe(false);
    game.tap(h.gate);
    run(game);
  }
}

describe('Game', () => {
  it('plays a move back and lands exactly on the settled state', () => {
    const game = new Game(cd);
    const events: GameEvent['type'][] = [];
    game.on((e) => events.push(e.type));
    const sluice = game.net.conn('bell-sluice');
    expect(game.tap(sluice)).toBe(true);
    expect(game.busy).toBe(true);
    run(game);
    expect(game.busy).toBe(false);
    expect(Array.from(game.displayLevels)).toEqual(Array.from(Float32Array.from(game.net.levels(game.state))));
    expect(events).toEqual(['gate', 'flowStart', 'settled', 'beatSolved']);
    expect(game.banking).toBe(true);
  });

  it('refuses gates that are not part of the current beat', () => {
    const game = new Game(cd);
    expect(game.tap(game.net.conn('quay-sea'))).toBe(false);
    expect(game.tap(game.net.conn('leat-weir-1'))).toBe(false);
  });

  it('rewinds to the exact previous state, even mid-flow', () => {
    const game = new Game(cd);
    const start = game.net.key(game.state);
    game.tap(game.net.conn('bell-sluice'));
    for (let i = 0; i < 30; i++) game.update(1 / 60);
    expect(game.rewind()).toBe(true);
    run(game);
    expect(game.net.key(game.state)).toBe(start);
    expect(game.history.length).toBe(0);
    expect(game.canRewind).toBe(false);
  });

  it('queues a tap made during a flow and applies it once settled', () => {
    const game = new Game(cd);
    solveBeat(game);
    game.advance();
    expect(game.beat).toBe(1);
    game.tap(game.net.conn('rope-steps'));
    game.update(1 / 60);
    expect(game.tap(game.net.conn('net-loft-sluice'))).toBe(true);
    run(game, 60);
    expect(game.history.length).toBe(2);
    expect(game.banking).toBe(true);
  });

  it('solves the whole district with hints, and a save round-trips at every point', () => {
    const game = new Game(cd);
    let solvedEvents = 0;
    game.on((e) => {
      if (e.type === 'districtSolved') solvedEvents++;
    });
    while (!game.finished) {
      solveBeat(game);
      const copy = new Game(cd);
      expect(copy.load(JSON.parse(JSON.stringify(game.toSave())))).toBe(true);
      expect(copy.net.key(copy.state)).toBe(game.net.key(game.state));
      game.advance();
    }
    expect(solvedEvents).toBe(1);
    const copy = new Game(cd);
    expect(copy.load(game.toSave())).toBe(true);
    expect(copy.finished).toBe(true);
  });

  it('rejects a save for another district or a corrupted one', () => {
    const game = new Game(cd);
    const save = game.toSave();
    expect(new Game(cd).load({ ...save, district: 'mill-row' })).toBe(false);
    expect(new Game(cd).load({ ...save, moves: [game.net.conn('quay-sea')] })).toBe(false);
    expect(new Game(cd).load({ ...save, entry: { volumes: [1], open: [] } })).toBe(false);
  });
});
