import { scopes } from '../../contract/scope.ts';

const words: readonly string[] = scopes;

// value: how high a machine stands among the scopes, by its place in their list; the first is what every machine has.
export type Level = number;

export const looks: Level = 0;

// value: the highest of some scopes, which holds the others; none is `looks`.
export function levelOf(given: readonly string[] | undefined): Level {
    return Math.max(looks, ...(given ?? []).map((one) => words.indexOf(one)));
}

// value: the scopes the memory keeps for a level: its own word, none for what every machine has.
export function keptFor(level: Level): readonly string[] {
    return level === looks ? [] : scopes.slice(level, level + 1);
}

const acts = [
    ['only look at machines', 'only look'],
    ['start and stop machines, and run commands in them', 'start and stop them'],
    ['create, change and delete machines', 'create, change and delete them'],
] as const;

export function mayDo(level: Level): string {
    return acts[level]?.[0] ?? acts[0][0];
}

export function couldDo(level: Level): string {
    return acts[level]?.[1] ?? acts[0][1];
}
