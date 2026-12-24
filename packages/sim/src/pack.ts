import type { CheckedContent } from '@groundhog/content';
import type { Dir } from './geom.ts';
import { SNAPSHOT_VERSION, type Snapshot } from './snapshot.ts';
import { compile, newEntity, type Entity, type Player, type Walker } from './world.ts';

const PACKED_VERSION = 3;

/** An entity's id, index in `defs`, x, y, rotation and owner, then any fields that aren't as they were when it was placed. */
type PackedEntity = [id: number, def: number, x: number, y: number, rot: Dir, owner: number, changed?: Partial<Entity>];

/** A snapshot for storing and sending. It leaves out what follows from the content, so it is a fifth to a tenth of the size. */
interface Packed extends Omit<Snapshot, 'owner' | 'path' | 'entities'> {
  /** Runs of equal tiles: a value, how many, the next value, how many, and so on. */
  owner: number[];
  path: number[];
  defs: string[];
  entities: PackedEntity[];
  players: Player[];
  walkers: Walker[];
}

export function packSnapshot(content: CheckedContent, s: Snapshot): string {
  const c = compile(content);
  const defs = [...new Set(s.entities.map((e) => e.def))];
  const packed: Packed = {
    ...s,
    version: PACKED_VERSION,
    owner: runs(s.owner),
    path: runs(s.path),
    defs,
    entities: s.entities.map((e) => {
      const placed = newEntity(c, e.id, e);
      const changed = (Object.keys(e) as Array<keyof Entity>).filter((k) => JSON.stringify(e[k]) !== JSON.stringify(placed[k]));
      const row: PackedEntity = [e.id, defs.indexOf(e.def), e.x, e.y, e.rot, e.owner];
      if (changed.length) row.push(Object.fromEntries(changed.map((k) => [k, e[k]])));
      return row;
    }),
  };
  return JSON.stringify(packed);
}

/** Read a stored snapshot: a packed one, or the plain JSON of a Snapshot that was stored before packing. */
export function unpackSnapshot(content: CheckedContent, data: string): Snapshot {
  const stored = JSON.parse(data) as Packed | Snapshot;
  if (!('defs' in stored)) return stored;
  const { defs, ...rest } = stored;
  if (rest.version !== PACKED_VERSION) throw new Error(`unsupported packed snapshot version ${rest.version}`);
  const c = compile(content);
  const size = rest.width * rest.height;
  return {
    ...rest,
    version: SNAPSHOT_VERSION,
    owner: tiles(rest.owner, size),
    path: tiles(rest.path, size),
    entities: rest.entities.map(([id, def, x, y, rot, owner, changed]) => ({ ...newEntity(c, id, { def: defs[def]!, x, y, rot, owner }), ...changed })),
  };
}

function runs(tiles: number[]): number[] {
  const out: number[] = [];
  for (const v of tiles) {
    if (out.length && out[out.length - 2] === v) out[out.length - 1]!++;
    else out.push(v, 1);
  }
  return out;
}

function tiles(runs: number[], size: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < runs.length; i += 2) for (let n = runs[i + 1]!; n > 0; n--) out.push(runs[i]!);
  if (out.length !== size) throw new Error(`snapshot covers ${out.length} tiles, not ${size}`);
  return out;
}
