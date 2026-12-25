import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Tier } from '../service.ts';
import { specificationsOf } from '../tiers.ts';
import { tierRead } from './read.ts';

const testFile = /\.(?:spec|test)\.ts$/u;

// value: the files bun test takes for tests, by their names.
const bunFile = /[._](?:spec|test)\.[cm]?[jt]sx?$/u;

export const ignoring = '--path-ignore-patterns=';

const tracked = (paths: readonly string[]): readonly string[] =>
    Bun.spawnSync(['git', 'ls-files', '--', ...paths])
        .stdout.toString()
        .split('\n')
        .filter((file) => file !== '');

// value: the test files git holds under the paths given whose tier is kept, each with the tier of the specification
// it imports; a file that imports none is a module test, run where `make test` runs.
export async function routed(
    paths: readonly string[],
    kept: (tier: Tier) => boolean,
): Promise<readonly { readonly file: string; readonly tier: Tier }[]> {
    const files = tracked(paths).filter((file) => testFile.test(file));
    const found: { readonly file: string; readonly tier: Tier }[] = [];
    for (const file of files) {
        const [specification, ...more] = specificationsOf(readFileSync(file, 'utf8'));
        if (more.length > 0) {
            throw new Error(
                `refused: ${file} imports ${String(more.length + 1)} specifications, and a test file imports one`,
            );
        }
        const path = specification === undefined ? '' : join(dirname(file), specification);
        const tier = path === '' ? 'emulated' : await tierRead(path);
        if (kept(tier)) {
            found.push({ file, tier });
        }
    }
    return found;
}

// value: the files bun test finds under the paths given, by its own naming, less those a pattern ignores and those of
// another tier.
export async function emulated(given: readonly string[]): Promise<readonly string[]> {
    const ignored = given
        .filter((word) => word.startsWith(ignoring))
        .map((word) => new Bun.Glob(word.slice(ignoring.length)));
    const paths = given.filter((word) => !word.startsWith('-'));
    const others = await routed(paths, (tier) => tier !== 'emulated');
    const away = new Set(others.map((each) => each.file));
    return tracked(paths).filter(
        (file) =>
            bunFile.test(file) && !away.has(file) && !ignored.some((glob) => glob.match(file)),
    );
}

// value: the files a list names, one a line, or the test files git holds under a folder.
export const filesOf = (path: string): readonly string[] =>
    path.endsWith('.txt')
        ? readFileSync(path, 'utf8')
              .split('\n')
              .filter((line) => line !== '')
        : tracked([path]).filter((file) => testFile.test(file));
