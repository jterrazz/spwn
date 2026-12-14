import type { State, States } from './state.ts';

// value: every lot's states, one file each under `__setup__/states/`, read whole; a lot adds its file and edits no list.
const FILES = import.meta.glob<States>('./states/*.ts', { eager: true });

/** Every state of every lot, in the order of their files. */
export const STATES: readonly State[] = Object.keys(FILES)
    .toSorted()
    .flatMap((file) => FILES[file]?.STATES ?? []);
