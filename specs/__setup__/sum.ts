import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

// value: the commit the oracle is frozen at: the Go the port is held to is the Go this commit builds.
export const frozenAt = 'c4ea7bd6c';

// value: the sha256 of a file's bytes.
export function fileSum(path: string): string {
    return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// value: what `oracle.sum` keeps: the sum of the oracle's files at the frozen commit, and the sum of the fixture its
// answers were last frozen into.
export type Sums = { readonly fixture: string; readonly source: string };

export function sums(file: string): Sums {
    return sumsOf(existsSync(file) ? readFileSync(file, 'utf8') : '');
}

// invariant: the oracle is frozen, so the sum of its source, once the base branch keeps one, is never another.
export function unmoved(base: Sums, now: Sums): readonly string[] {
    return base.source === '' || base.source === now.source
        ? []
        : [
              `the oracle source sum moved from ${base.source} to ${now.source}: the oracle is frozen`,
          ];
}

export function sumsOf(text: string): Sums {
    const read = new Map(
        text
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => {
                const words = line.split(' ');
                return [words[0] ?? '', words.at(-1) ?? ''] as const;
            }),
    );
    return { fixture: read.get('fixture') ?? '', source: read.get('source') ?? '' };
}

// invariant: an oracle is the Go frozen at `frozenAt` when the sum of its files is the one kept, and a frozen oracle is
// the fixture last recorded when the fixture's sum is the one kept; a sum not measured this run is not judged.
export function heldTo(
    kept: Sums,
    now: { readonly fixture?: string; readonly source?: string },
): readonly string[] {
    return [
        ...(now.source === undefined || now.source === kept.source
            ? []
            : [
                  `the oracle's files sum to ${now.source}, not to ${kept.source || 'nothing kept'}, the sum of its Go at ${frozenAt}`,
              ]),
        ...(now.fixture === undefined || now.fixture === kept.fixture
            ? []
            : [
                  `the fixture sums to ${now.fixture}, not to ${kept.fixture || 'nothing kept'}, the sum its last recording kept`,
              ]),
    ];
}
