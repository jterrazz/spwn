import type { Space } from '../gateway/engine.ts';

/** The pages of the desktop's own, which no engine draws: the Guide and its Settings. */
export const AROUND = {
    guide: 'around/guide',
    settings: 'around/settings',
} as const;

/** The first page of a space. */
export function first(space: Space): string {
    return `${space}/overview`;
}
