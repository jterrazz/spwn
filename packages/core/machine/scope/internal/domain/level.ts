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

// value: the scope of a level, the first of them included.
export function wordOf(level: Level): (typeof scopes)[number] {
    return scopes[level] ?? scopes[0];
}

// invariant: the window cuts a long sentence at a comma, a colon or a semicolon, so these words hold none, and open
// with what weighs most.
const acts = [
    ['only look at machines', 'only look'],
    [
        'run commands in machines and start or stop them',
        'run commands in them and start or stop them',
    ],
    [
        'delete or create or change machines and run commands in them',
        'delete or create or change them',
    ],
] as const;

export function mayDo(level: Level): string {
    return acts[level]?.[0] ?? acts[0][0];
}

export function couldDo(level: Level): string {
    return acts[level]?.[1] ?? acts[0][1];
}
