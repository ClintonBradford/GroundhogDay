import { useMutation } from 'convex/react';
import { useEffect, useRef, useState } from 'react';
import type { NetGame } from '#/game/net-game.ts';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { MAX_MESSAGE } from '../../convex/limits';
import type { MapControls } from './Game.tsx';
import { useAttempt } from './Seats.tsx';
import { Swatch } from './Swatch.tsx';
import { useGame } from './use-game.ts';

/** How long a new message shows beside the closed chat. */
const PEEK_MS = 10_000;

const readKey = (worldId: string) => `groundhog.read.${worldId}`;

/** What the players say to each other, and pointing at the map: a button that opens the chat, over the map's left side. */
export function Chat({ worldId, sessionId, game, map }: { worldId: Id<'worlds'>; sessionId: string; game: NetGame; map: MapControls }) {
  const messages = useGame(game, (g) => g.messages);
  const send = useMutation(api.chat.say);
  const { attempt, alert } = useAttempt();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  /** The last message read in this browser, so that what was said while they were away counts as new. */
  const [read, setRead] = useState(() => Number(localStorage.getItem(readKey(worldId))) || 0);
  /** The newest message to have come while the chat was closed, for as long as it shows. */
  const [peek, setPeek] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const newest = messages.at(-1)?.n ?? 0;
  const fresh = messages.filter((m) => m.n > read && m.seat !== game.player);

  useEffect(() => {
    if (!open || !newest) return;
    localStorage.setItem(readKey(worldId), String(newest));
    setRead(newest);
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [open, newest, worldId]);

  useEffect(() => {
    if (open || !newest) return;
    setPeek(newest);
    const timer = setTimeout(() => setPeek(null), PEEK_MS);
    return () => clearTimeout(timer);
  }, [open, newest]);

  // Enter starts typing, from anywhere that has no use for it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || (e.target instanceof Element && e.target.closest('button, a, input, select, textarea, .modal'))) return;
      e.preventDefault();
      setOpen(true);
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const say = () => {
    if (!text.trim()) return;
    // The box is free for the next message at once. What was refused goes back into it, unless there is more by then.
    setText('');
    void attempt(() =>
      send({ worldId, sessionId, text }).catch((e: unknown) => {
        setText((typed) => typed || text);
        throw e;
      }),
    );
  };
  const point = (
    <button className={`button plain${map.pointing ? ' on' : ''}`} aria-pressed={map.pointing} title="Show everybody a place on the map: click it after this (P)" onClick={() => map.setPointing(!map.pointing)}>
      Point
    </button>
  );

  if (!open) {
    const shown = fresh.find((m) => m.n === peek);
    return (
      <>
        <div className="chat-bar">
          <button className="button plain" onClick={() => setOpen(true)} title="Talk to the other players (Enter)">
            Chat {fresh.length > 0 && <span className="badge">{fresh.length} new</span>}
          </button>
          {point}
        </div>
        {shown && (
          <button className="panel peek" onClick={() => setOpen(true)}>
            <Swatch seat={shown.seat} /> <b>{shown.name}:</b> {shown.text}
          </button>
        )}
      </>
    );
  }
  return (
    <div className="panel chat" role="region" aria-label="Chat">
      <header>
        <strong>Chat</strong>
        <button onClick={() => setOpen(false)} aria-label="Close chat">
          ✕
        </button>
      </header>
      <ol ref={list} role="log">
        {messages.length ? (
          messages.map((m) => (
            <li key={m.n} title={new Date(m.at).toLocaleString()}>
              <Swatch seat={m.seat} /> <b>{m.name}:</b> {m.text}
            </li>
          ))
        ) : (
          <li className="muted">Nobody has said anything yet.</li>
        )}
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          say();
        }}
      >
        <input
          ref={input}
          value={text}
          maxLength={MAX_MESSAGE}
          placeholder="Say something"
          aria-label="Message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
        />
        <button className="button" disabled={!text.trim()}>
          Send
        </button>
        {point}
      </form>
      {alert}
    </div>
  );
}
