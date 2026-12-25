import { edges, Picture } from '#/components/Picture.tsx';
import { bake, type Sprite } from '#/game/art/bake.ts';
import type { Placed } from '#/game/scene.ts';
import { useLook, type Look } from './look.ts';

/** A drawing, or several put together. */
export type Art = Sprite | readonly Placed[];

export const put = (art: Sprite, x = 0, y = 0, more: Partial<Placed> = {}): Placed => ({ art, x, y, ...more });

/** Whether a drawing reaches the edge of its box, where the rest of it is cut off, by name. */
const cut = new Map<string, boolean>();
function isCutOff(art: Sprite) {
  const known = cut.get(art.name);
  if (known !== undefined) return known;
  const painted = bake(art, 2);
  const { width, height } = painted;
  const { data } = painted.getContext('2d')!.getImageData(0, 0, width, height);
  const inked = (x: number, y: number) => data[(y * width + x) * 4 + 3]! > 60;
  let found = false;
  for (let x = 0; x < width; x++) found ||= inked(x, 0) || inked(x, height - 1);
  for (let y = 0; y < height; y++) found ||= inked(0, y) || inked(width - 1, y);
  cut.set(art.name, found);
  return found;
}

/** Art at the size the toolbar is set to. A red frame means that a drawing's box is too small and cuts it off. */
export function Drawing({ art, name }: { art: Art; name?: string | undefined }) {
  const { size } = useLook();
  const parts = 'draw' in art ? [put(art)] : art;
  const edge = (i: 0 | 1 | 2 | 3) => (i < 2 ? Math.min : Math.max)(...parts.map((p) => edges(p)[i]));
  return (
    <figure className={parts.some((p) => isCutOff(p.art)) ? 'drawing cut-off' : 'drawing'}>
      <Picture parts={parts} width={(edge(2) - edge(0)) * size} height={(edge(3) - edge(1)) * size} />
      {name && <figcaption className="muted">{name}</figcaption>}
    </figure>
  );
}

type Drawings = (look: Look) => ReadonlyArray<readonly [art: Art, name?: string]>;

/** Drawings side by side. */
export function Shelf({ title, of }: { title?: string; of: Drawings }) {
  const look = useLook();
  return (
    <section className="shelf">
      {title && <h2>{title}</h2>}
      <div>
        {of(look).map(([art, name], i) => (
          <Drawing key={i} art={art} name={name} />
        ))}
      </div>
    </section>
  );
}

/** For a story that shows a shelf: only the toolbar changes it. */
export const shelf = (of: Drawings) => ({ render: () => <Shelf of={of} />, parameters: { controls: { disable: true } } });
