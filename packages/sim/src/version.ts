/**
 * The version of the simulation's rules: what a given world and commands turn into. Everyone in a world must
 * run the same one, so raise it with any change that gives different results. test/golden.test.ts fails when
 * one does, and says what to do.
 */
export const SIM_RULES = 2;
