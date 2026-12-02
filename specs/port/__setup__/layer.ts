import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { divergences, untranslated } from './ledger.ts';
import type { Named, Untranslated } from './ledger.ts';
import { callBy } from './owing.ts';

// value: what the repository holds of one zone: its Go tests, the titles of its TypeScript tests, its lines of
// `untranslated.txt`, the calls its Go declares, the calls the port declares and the calls `untranslated.txt` owes
// (the differential compares those of the first the second holds), and the calls the recorded lines of the desktop ask.
export type Facts = {
    readonly calls: readonly string[];
    readonly declared: ReadonlySet<string>;
    readonly dropped: ReadonlySet<string>;
    readonly goTests: readonly Named[];
    readonly owedCalls: ReadonlySet<string>;
    readonly owed: readonly Untranslated[];
    readonly recorded: readonly string[];
    readonly refused: readonly string[];
    readonly titles: ReadonlySet<string>;
    readonly zone: string;
};

// value: what the runs of a zone ended with: `bun test` of the zone, and the differential when the zone has a call it
// compares, which is the empty answer for a zone with none.
export type Ran = { readonly differential: number | undefined; readonly tests: number };

// value: a count held now and the same count at the base the branch was cut from, the base being absent when the base
// held no such file.
export type Level = { readonly base: number | undefined; readonly now: number };

// value: the two counts that only move one way: the lines of `untranslated.txt` a zone owes, which only shrink, and the
// stories that pass, which only rise.
export type Ceilings = { readonly stories: Level; readonly untranslated: Level };

// value: what a zone is judged to be: the lines to print, and what is missing, empty for a zone that matches.
export type Judged = { readonly lines: readonly string[]; readonly missing: readonly string[] };

const skipped = new Set(['.artifacts', '.git', 'node_modules']);
const recording = 'app/desktop/specs/pages/engine.json';
const calledOf = /^\s*Name:\s+"(?<call>[a-z-]+\.[a-z-]+)"/gmu;
const testOf = /^func (?<name>Test\w+)\(/gmu;
const titleOf = /['"`](?<title>test[A-Z]\w*)(?=[:'"`])/gu;

function files(root: string, folder: string): readonly string[] {
    return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
        const path = `${folder}/${entry.name}`;
        if (skipped.has(entry.name)) {
            return [];
        }
        return entry.isDirectory() ? files(root, path) : [path];
    });
}

function text(root: string, path: string): string {
    return existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : '';
}

function matched(source: string, expression: RegExp, group: string): readonly string[] {
    return [...source.matchAll(expression)].map((one) => one.groups?.[group] ?? '');
}

function recordedCalls(root: string): readonly string[] {
    try {
        const read: unknown = JSON.parse(text(root, recording));
        return Array.isArray(read)
            ? read.flatMap((one: unknown) => {
                  const call: unknown =
                      typeof one === 'object' && one !== null ? Reflect.get(one, 'call') : '';
                  return typeof call === 'string' && call !== '' ? [call] : [];
              })
            : [];
    } catch {
        return [];
    }
}

// value: the lines of an `untranslated.txt` whose file is in the zone, and the lines it refused.
export function owedIn(
    source: string,
    zone: string,
): { readonly lines: readonly Untranslated[]; readonly refused: readonly string[] } {
    const own = untranslated(source);
    return {
        lines: own.lines.filter((one) => one.path === zone || one.path.startsWith(`${zone}/`)),
        refused: own.refused,
    };
}

// invariant: a zone is a folder of the repository, and everything under it is its own: its Go tests (`func Test…`),
// the titles of the tests its TypeScript writes, its lines of `untranslated.txt` by the file each names, and the calls
// its Go declares outside its tests (`Name: "x.y"`); a zone that is no folder is refused, never read as empty. The calls
// the port declares are handed in, read by the caller from the engine's composition, never from a file of the ledger.
export function facts(root: string, zone: string, declared: ReadonlySet<string>): Facts | string {
    const folder = join(root, zone);
    if (!existsSync(folder) || !statSync(folder).isDirectory()) {
        return `refused: ${zone} is no folder of the repository`;
    }
    const found = files(root, zone);
    const source = text(root, 'specs/port/untranslated.txt');
    const own = owedIn(source, zone);
    return {
        calls: found
            .filter((one) => one.endsWith('.go') && !one.endsWith('_test.go'))
            .flatMap((one) => matched(text(root, one), calledOf, 'call'))
            .toSorted(),
        declared,
        dropped: new Set(
            divergences(text(root, 'specs/port/divergences.md')).rows.flatMap((row) =>
                row.tests.map((one) => `${one.path}::${one.name}`),
            ),
        ),
        goTests: found
            .filter((one) => one.endsWith('_test.go'))
            .flatMap((one) =>
                matched(text(root, one), testOf, 'name').map((name) => ({ name, path: one })),
            ),
        owed: own.lines,
        owedCalls: new Set(
            untranslated(source)
                .lines.filter((one) => one.path === callBy)
                .map((one) => one.name),
        ),
        recorded: recordedCalls(root),
        refused: own.refused,
        titles: new Set(
            found
                .filter((one) => one.endsWith('.test.ts'))
                .flatMap((one) => matched(text(root, one), titleOf, 'title')),
        ),
        zone,
    };
}

// value: the title a Go test is given as a TypeScript test: its name with `test` for `Test`.
function twin(name: string): string {
    return `test${name.slice('Test'.length)}`;
}

function lineCount(count: number): string {
    return `${String(count)} ${count === 1 ? 'line' : 'lines'}`;
}

// value: the calls of a zone the differential compares, which it runs for.
export function compares(found: Facts): readonly string[] {
    return found.calls.filter((one) => found.declared.has(one));
}

function twinless(found: Facts): readonly string[] {
    const owes = new Set(found.owed.map((one) => `${one.path}::${one.name}`));
    return found.goTests
        .filter((one) => {
            const key = `${one.path}::${one.name}`;
            return !found.titles.has(twin(one.name)) && !owes.has(key) && !found.dropped.has(key);
        })
        .map(
            (one) =>
                `${one.path}::${one.name} has no twin \`${twin(one.name)}\` and no line of untranslated.txt`,
        );
}

function unknown(found: Facts): readonly string[] {
    return found.calls
        .filter((one) => !found.declared.has(one) && !found.owedCalls.has(one))
        .flatMap((one) => {
            const recorded = found.recorded.filter((line) => line === one).length;
            return [
                `the differential does not compare ${one}: the port does not declare it and no line of untranslated.txt owes it`,
                ...(recorded === 0
                    ? []
                    : [
                          `${String(recorded)} recorded ${recorded === 1 ? 'line' : 'lines'} of ${one} ask a call the port does not declare`,
                      ]),
            ];
        });
}

function ceilingsOf(found: Facts, ceilings: Ceilings): readonly string[] {
    const { stories, untranslated: owes } = ceilings;
    return [
        ...(owes.base !== undefined && owes.now > owes.base
            ? [
                  `untranslated.txt holds ${lineCount(owes.now)} of ${found.zone}, and ${String(owes.base)} at the base: a ceiling is not raised`,
              ]
            : []),
        ...(stories.base !== undefined && stories.now < stories.base
            ? [
                  `the stories floor is ${String(stories.now)}, and ${String(stories.base)} at the base: a floor only rises`,
              ]
            : []),
    ];
}

// invariant: a zone matches when each of the five things a machine can hold is whole: every Go test twinned, owed or
// dropped by a row of divergences.md; `bun test` of the zone green; every call of the zone declared by the port or
// owed; the differential green when the zone has a call it compares; and no ceiling raised. What no machine holds, the
// replay of recorded lines among it, is printed beside the answer, never counted in it. A ledger line that is no line
// is a thing missing too.
export function judged(found: Facts, ran: Ran, ceilings: Ceilings): Judged {
    const missing = [
        ...found.refused,
        ...twinless(found),
        ...(ran.tests === 0 ? [] : [`bun test of ${found.zone} exited ${String(ran.tests)}`]),
        ...unknown(found),
        ...(compares(found).length === 0 || ran.differential === 0
            ? []
            : [`the differential exited ${String(ran.differential ?? 'none: it was not run')}`]),
        ...ceilingsOf(found, ceilings),
    ];
    const compared = compares(found).length;
    return {
        lines: [
            `${found.zone}: ${String(found.goTests.length)} Go tests, ${String(found.owed.length)} owed in untranslated.txt, ${String(found.calls.length)} calls, ${String(compared)} compared`,
            ...missing.map((one) => `  missing: ${one}`),
            'not held by a machine: bun test in the macOS VM, the replay of recorded lines (the recordings of app/specs/recorded_test.go are not read), the guards seen red, the reads, typescript check',
            missing.length === 0 ? `${found.zone} matches` : `${found.zone} does not match`,
        ],
        missing,
    };
}
