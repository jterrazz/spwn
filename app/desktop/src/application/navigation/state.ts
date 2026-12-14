import type { Space } from '../gateway/engine.ts';

/** The pages of the desktop's own, which no engine draws: the Guide, its Settings and its Images. */
export const AROUND = {
    guide: 'around/guide',
    images: 'around/images',
    settings: 'around/settings',
} as const;

/** The first page of a space. */
export function first(space: Space): string {
    return `${space}/overview`;
}
