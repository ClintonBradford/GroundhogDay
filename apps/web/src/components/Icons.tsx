import type { Tool } from '#/game/tools.ts';

/** Ink colour shared with the renderer's line-art style (palette.ts INK). */
const INK = '#4a3426';
const line = { stroke: INK, strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** An isometric box: footprint half-width `hw`, half-depth `hd`, height `h`, centred at (16, cy). */
function Box({ hw, hd, h, cy, side, top }: { hw: number; hd: number; h: number; cy: number; side: string; top: string }) {
  const t = `16,${cy - hd - h} ${16 + hw},${cy - h} 16,${cy + hd - h} ${16 - hw},${cy - h}`;
  return (
    <>
      <polygon points={`${16 - hw},${cy - h} 16,${cy + hd - h} 16,${cy + hd} ${16 - hw},${cy}`} fill={side} {...line} />
      <polygon points={`${16 + hw},${cy - h} 16,${cy + hd - h} 16,${cy + hd} ${16 + hw},${cy}`} fill={top === side ? side : shade(side)} {...line} />
      <polygon points={t} fill={top} {...line} />
    </>
  );
}

const shade = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(v * 0.85);
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
};

const tile = (fill: string) => <polygon points="16,10 29,17 16,24 3,17" fill={fill} {...line} />;

/** Small line-art icons for the tool bar, in the game's cartoon isometric style. */
export function ToolIcon({ tool }: { tool: Tool }) {
  let body: React.ReactNode;
  switch (tool.kind) {
    case 'inspect':
      body = (
        <>
          <circle cx="14" cy="14" r="7" fill="#e3f2fd" {...line} />
          <path d="M19 19 L26 26" {...line} strokeWidth={3} />
        </>
      );
      break;
    case 'path':
      body =
        tool.path === 'dirt' ? (
          tile('#a47148')
        ) : (
          <>
            {tile('#a9a59c')}
            <polygon points="16,13 23,17 16,21 9,17" fill="none" {...line} strokeWidth={1} />
          </>
        );
      break;
    case 'demolish':
      // A shovel.
      body = (
        <>
          <path d="M8 24 L20 12" {...line} strokeWidth={2.5} />
          <path d="M18 8 L24 14 L28 6 Z" fill="#b0bec5" {...line} />
          <path d="M6 22 L10 26" {...line} strokeWidth={3} />
        </>
      );
      break;
    case 'build':
      switch (tool.building) {
        case 'home':
          body = (
            <>
              <ellipse cx="16" cy="18" rx="12" ry="6" fill="#6d4c41" {...line} />
              <ellipse cx="16" cy="17" rx="6" ry="3" fill="#2b1b14" />
            </>
          );
          break;
        case 'workshop_small':
          body = <Box hw={10} hd={5} h={7} cy={21} side="#c9a66b" top="#e0c48c" />;
          break;
        case 'workshop_large':
          body = <Box hw={13} hd={6.5} h={9} cy={23} side="#c9a66b" top="#e0c48c" />;
          break;
        case 'maypole':
          body = (
            <>
              <path d="M16 7 Q10 14 8 26" fill="none" stroke="#f06292" strokeWidth={2} />
              <path d="M16 7 Q22 14 24 26" fill="none" stroke="#ffd54f" strokeWidth={2} />
              <rect x="14.5" y="6" width="3" height="22" rx="1" fill="#f6e7c8" {...line} strokeWidth={1.2} />
              <circle cx="16" cy="5" r="3.5" fill="#81c784" {...line} strokeWidth={1.2} />
            </>
          );
          break;
        default:
          body = <Box hw={10} hd={5} h={7} cy={21} side="#bdbdbd" top="#e0e0e0" />;
      }
  }
  return (
    <svg className="icon" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
      {body}
    </svg>
  );
}
