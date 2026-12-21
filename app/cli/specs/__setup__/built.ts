import { globSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

// value: the member the stories run in, and what the global setup builds and places there once a run: the program,
// the stand-in of Spwn Next every story runs through, and the engine that stops answering.
export const MEMBER = resolve(import.meta.dirname, '../..');
export const ROOT = resolve(MEMBER, '../..');

// value: the file `make port-stories` lays for the length of its run: where it stands, every story runs, and not only
// the story files `specs/port/stories-passing.txt` lists.
export const EVERY_STORY = resolve(ROOT, '.artifacts/port/stories-build');
export const BINARY = resolve(MEMBER, '.artifacts/go/spwn');
export const OPENED = resolve(MEMBER, '.artifacts/go/spwn-opened');
export const ENGINE = resolve(MEMBER, '.artifacts/go/spwn-engine');
export const LOST = resolve(MEMBER, '.artifacts/go/spwn-lost.mjs');

// value: the engine's own `tart` a ground of machines lays at its place, built once a run, and the file of its sum.
export const TART = resolve(MEMBER, '.artifacts/go/spwn-tart');
export const TART_SUM = `${TART}.sum`;

const patterns = [
    'app/cli/specs/stories/**/*.spec.yaml',
    'extensions/*/specs/stories/**/*.spec.yaml',
];

// invariant: a linux- story needs the host absent from the fleet. Even the full port run must
// exclude it on a Mac, where checks can fall back to programs on This Mac.
export function selected(every: boolean, platform: string): string[] {
    const paths = every
        ? globSync(patterns, { cwd: ROOT })
        : readFileSync(resolve(ROOT, 'specs/port/stories-passing.txt'), 'utf8').split('\n');
    return paths
        .filter(
            (path) => path !== '' && (platform === 'linux' || !basename(path).startsWith('linux-')),
        )
        .map((path) => `../../${path}`);
}
