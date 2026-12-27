import { ownerColour } from '#/game/palette.ts';

/** A dab of a player's colour. */
export const Swatch = ({ seat }: { seat: number }) => <span className="swatch" style={{ background: `#${ownerColour(seat).toString(16).padStart(6, '0')}` }} />;
