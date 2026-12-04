import { describe, expect, it } from 'vitest';
import { compileDistrict } from './compile';
import { Nav } from './nav';
import { town } from './town';

describe.each(town.map((t) => [t.def.id, t.def] as const))('walkways in %s', (_id, def) => {
  const nav = new Nav(compileDistrict(def));

  it('every waypoint stands somewhere walkable', () => {
    for (const [name, [x, z]] of Object.entries(def.waypoints)) expect(nav.isWalkable(x, z), name).toBe(true);
  });

  it.each(def.villagers.map((v) => [v.id, v] as const))('%s can walk their whole routine', (_vid, v) => {
    const stops = [v.enter, ...v.routine.map((r) => r.at), v.routine[0].at];
    for (let i = 0; i + 1 < stops.length; i++) {
      const path = nav.path(def.waypoints[stops[i]], def.waypoints[stops[i + 1]]);
      expect(path, `${stops[i]} → ${stops[i + 1]}`).not.toBeNull();
      // No sudden jumps in height except along a flight of steps (which climbs gradually over its length).
      for (let k = 1; k < path!.length; k++) {
        const a = path![k - 1];
        const b = path![k];
        const run = Math.hypot(b.x - a.x, b.z - a.z);
        expect(Math.abs(b.y - a.y) / Math.max(run, 0.05), `${stops[i]} → ${stops[i + 1]} slope`).toBeLessThan(3.2);
      }
    }
  });
});
