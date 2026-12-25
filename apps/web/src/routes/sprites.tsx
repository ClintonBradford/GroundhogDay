import { createFileRoute, notFound } from '@tanstack/react-router';
import { lazy, Suspense, useEffect, useState } from 'react';

/** Every drawing there is, for looking at while drawing. Only in development, so players never download it. */
export const Route = createFileRoute('/sprites')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: Sprites,
});

// Checked here too, so that the build leaves it out.
const Gallery = import.meta.env.DEV ? lazy(() => import('#/components/Gallery.tsx')) : () => null;

function Sprites() {
  // Drawing needs a browser.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready && <Suspense fallback={<div className="loading">Sharpening the pencils…</div>}><Gallery /></Suspense>;
}
