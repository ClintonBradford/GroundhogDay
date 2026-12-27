import { useEffect, useState } from 'react';
import { Ear } from '#/game/ear.ts';
import { isMuted, play, setMuted } from '#/game/sound.ts';
import type { GameSource } from '#/game/source.ts';

/** Plays what there is to hear in a game, unless the player has turned the sound off (also with M). */
export function SoundButton({ game }: { game: GameSource }) {
  const [muted, setMutedHere] = useState(isMuted);

  useEffect(() => {
    const ear = new Ear(game);
    return game.subscribe(() => ear.hear().forEach(play));
  }, [game]);

  const toggle = () => {
    setMuted(!muted);
    setMutedHere(!muted);
    // So that they hear it is on.
    if (muted) play('choose');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'm' && e.key !== 'M') || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof Element && e.target.closest('input:not([type=radio], [type=checkbox]), select, textarea, .modal'))) return;
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <button className="panel sound" onClick={toggle} aria-pressed={!muted} aria-label="Sound" title={`Sound ${muted ? 'off' : 'on'} (M)`}>
      <svg width="30" height="28" viewBox="0 0 30 28" aria-hidden="true">
        <path d="M3 10 L9 10 L16 4 L16 24 L9 18 L3 18 Z" className="speaker" />
        {muted ? <path d="M21 10 L28 18 M28 10 L21 18" /> : <path d="M20 10 Q23 14 20 18 M24 6.5 Q30 14 24 21.5" />}
      </svg>
    </button>
  );
}
