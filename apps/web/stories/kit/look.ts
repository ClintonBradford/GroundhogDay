import { createContext, useContext } from 'react';

/** What the toolbar above every story is set to. */
export interface Look {
  player: number;
  night: boolean;
  /** Times the size things have in the game at zoom 1. */
  size: number;
}

export const LookContext = createContext<Look>({ player: 0, night: false, size: 2 });
export const useLook = () => useContext(LookContext);
