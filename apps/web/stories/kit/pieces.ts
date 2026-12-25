/** Things made of several drawings, put together as in the game. */
import { checkContent } from '@groundhog/content';
import { boardSprite, dishAt, dishRest, kitchenSprite, paintboxSprite, planterSprite, statueSprite, type WorkshopPlan } from '#/game/art/buildings.ts';
import { cartSprite, seat, type Rig } from '#/game/art/carts.ts';
import { goodSprite } from '#/game/art/goods.ts';
import { hogSprite, type HogPose } from '#/game/art/hogs.ts';
import { at } from '#/game/art/shapes.ts';
import { plannedContent } from '#/game/demo.ts';
import type { Placed } from '#/game/scene.ts';
import { put } from './Drawing.tsx';

/** The game's content with everything that is still waiting. */
export const content = checkContent(plannedContent);
export const gems = content.goods.filter((g) => g.kind === 'gem').map((g) => g.id);

/** A groundhog with something on its head, or two things if it is a hauler. */
export function laden(pose: HogPose, ...goods: string[]): Placed[] {
  const wide = goods.length > 1 ? 11 : 0;
  return [put(hogSprite(pose)), ...goods.map((g, i) => put(goodSprite(g), (i ? 1 : -1) * wide, wide ? -45 : -39.5, { size: 1.05 }))];
}

export function cart(rig: Rig, home: number, player: number, heading: number, good?: string): Placed[] {
  const art = cartSprite({ rig, home, player, heading, carrying: good !== undefined });
  const [x, y] = seat({ rig, heading });
  return [put(art, 0, 0, { flip: art.flip }), ...(good === undefined ? [] : [put(goodSprite(good), x, y - 39.5, { size: 1.05 })])];
}

export const plans = {
  small: { w: 2, h: 2, roles: ['in', 'in', 'in', 'out'] },
  large: { w: 3, h: 3, roles: ['in', 'in', 'in', 'in', 'solid', 'in', 'solid', 'out', 'solid'] },
  thrifty: { w: 2, h: 2, roles: ['in', 'solid', 'in', 'out'] },
} satisfies Record<string, WorkshopPlan>;

/** A workshop with goods in its dishes, the finished one last. */
export function workshop(plan: WorkshopPlan, player: number, makes: string | null, dishes: ReadonlyArray<string | null>, night: boolean): Placed[] {
  let slot = 0;
  const standing = plan.roles.flatMap((role, i) => {
    const good = role === 'solid' ? null : dishes[slot++];
    const depth = at(...dishAt(plan, i))[1];
    if (role === 'solid' && plan.roles.length % 2 && i === (plan.roles.length - 1) / 2) return [];
    if (role === 'solid') return [{ depth, part: put(planterSprite(), ...at(...dishAt(plan, i))) }];
    return good ? [{ depth, part: put(goodSprite(good), ...dishRest(plan, i), { size: role === 'out' ? 1.08 : 0.92 }) }] : [];
  });
  const kitchen = { depth: 0, part: put(kitchenSprite(plan, makes, night)) };
  return [put(boardSprite(plan, player)), ...[...standing, kitchen].sort((a, b) => a.depth - b.depth).map((s) => s.part)];
}

/** An altar that has been given the first few of the goods it wants. */
export function altar(def: string, melted: boolean, given: number): Placed[] {
  const wants = content.buildings.find((b) => b.id === def)!.wants.flatMap(({ good, count }) => Array.from({ length: count }, () => good));
  const state = { def, melted, offerings: wants.map((good, i) => ({ good, given: i < given })) };
  return [put(paintboxSprite(state)), put(statueSprite(state))];
}
