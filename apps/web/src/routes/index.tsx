import { createFileRoute } from '@tanstack/react-router';
import { Game } from '#/components/Game.tsx';

export const Route = createFileRoute('/')({ component: Play });

function Play() {
  return <Game />;
}
