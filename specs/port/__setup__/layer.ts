import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { divergences, untranslated } from './ledger.ts';
import type { Named, Untranslated } from './ledger.ts';
import { askedUnanswered, comparedOf } from './lines.ts';
import type { Asking } from './lines.ts';
import { callBy } from './owing.ts';
import { recordings } from './recordings.ts';

// value: one test of a `bun test` run that passed, as bun's JUnit report writes it: the file that holds it from the
// root of the repository, its name, and the assertions it made.
export type Case = { readonly assertions: number; readonly file: string; readonly name: string };

// value: what the repository holds of one zone: its Go tests, the tests of its TypeScript that ran and passed, its lines
// of `untranslated.txt`, the calls its Go declares, the calls the port declares and the calls `untranslated.txt` owes
// (the differential compares those of the first the second holds), the calls the recorded lines of the desktop ask, and
// the lines the differential last asked each call it compares, as `compared.txt` keeps them.
export type Facts = {
    readonly asked: ReadonlyMap<string, readonly Asking[]>;
    readonly calls: readonly string[];
    readonly declared: ReadonlySet<string>;
    readonly dropped: ReadonlySet<string>;
    readonly goTests: readonly Named[];
    readonly owedCalls: ReadonlySet<string>;
    readonly owed: readonly Untranslated[];
    readonly passed: readonly Case[];
    readonly recorded: readonly string[];
    readonly refused: readonly string[];
    readonly zone: string;
};

// value: what the runs of a zone ended with: `bun test` of the zone, and the differential and the replay of the
// recordings against the port's engine when the zone has a call it compares, each the empty answer for a zone with none.
export type Ran = {
    readonly differential: number | undefined;
    readonly replay: number | undefined;
    readonly tests: number;
};

// value: a count held now and the same count at the base the branch was cut from, the base being absent when the base
// held no such file.
export type Level = { readonly base: number | undefined; readonly now: number };

// value: the two counts that only move one way: the lines of `untranslated.txt` a zone owes, which only shrink, and the
// stories that pass, which only rise.
export type Ceilings = { readonly stories: Level; readonly untranslated: Level };

// value: what a zone is judged to be: the lines to print, and what is missing, empty for a zone that matches.
export type Judged = { readonly lines: readonly string[]; readonly missing: readonly string[] };

const skipped = new Set(['.artifacts', '.git', 'node_modules']);

// value: the oracle's module from the root, where the Go of a zone stands at the zone's own path.
export const oracle = '__legacy__/go';
const calledOf = /^\s*Name:\s+"(?<call>[a-z-]+\.[a-z-]+)"/gmu;
const testOf = /^func (?<name>Test\w+)\(/gmu;
const caseOf = /<testcase\b(?<attributes>[^>]*?)(?:\/>|>(?<body>[\s\S]*?)<\/testcase>)/gu;
const attributeOf = /(?<name>\w+)="(?<value>[^"]*)"/gu;
const childOf = /<(?:error|failure|skipped)\b/u;
const entities: Readonly<Record<string, string>> = {
    '&amp;': '&',
    '&apos;': "'",
    '&gt;': '>',
    '&lt;': '<',
    '&quot;': '"',
};

function unescaped(value: string): string {
    return value.replaceAll(/&(?:amp|apos|gt|lt|quot);/gu, (one) => entities[one] ?? one);
}

function attributes(source: string): ReadonlyMap<string, string> {
    return new Map(
        [...source.matchAll(attributeOf)].map((one): [string, string] => [
            one.groups?.name ?? '',
            unescaped(one.groups?.value ?? ''),
        ]),
    );
}

// invariant: a twin is a test that RAN AND PASSED, read from the JUnit report of `bun test` of the zone, never from the
// text of a test file: a case with a child (a failure, an error, a skip, which is what a todo is) is not kept, and a file
// outside the repository is written from its root. The report is bun's, the cases are in the order it ran them.
export function passed(report: string, root: string): readonly Case[] {
    return [...report.matchAll(caseOf)].flatMap((one) => {
        if (childOf.test(one.groups?.body ?? '')) {
            return [];
        }
        const read = attributes(one.groups?.attributes ?? '');
        const file = read.get('file') ?? '';
        return [
            {
                assertions: Number(read.get('assertions') ?? 0),
                file: file.startsWith(`${root}/`) ? file.slice(root.length + 1) : file,
                name: read.get('name') ?? '',
            },
        ];
    });
}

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

// value: the lines of an `untranslated.txt` whose file is in the zone, and the lines it refused.
export function owedIn(
    source: string,
    zone: string,
): { readonly lines: readonly Untranslated[]; readonly refused: readonly string[] } {
    const own = untranslated(source);
    return {
        lines: own.lines.filter((one) =>
            [zone, `${oracle}/${zone}`].some(
                (folder) => one.path === folder || one.path.startsWith(`${folder}/`),
            ),
        ),
        refused: own.refused,
    };
}

// invariant: a zone is a folder of the repository, and everything under it is its own: its Go tests (`func Test…`)
// and the calls its Go declares outside its tests (`Name: "x.y"`), both read from the zone's path in the oracle's module,
// and its lines of `untranslated.txt` by the file each names; a zone that is a folder neither of the root nor of the
// oracle's module is refused, never read as empty. The calls the port declares and the tests that ran and passed are
// handed in, the first read by the caller from the engine's composition, the second from the report of `bun test` of
// the zone, never from a file of the ledger or the text of a test.
export function facts(
    root: string,
    zone: string,
    declared: ReadonlySet<string>,
    ran: readonly Case[],
): Facts | string {
    const go = `${oracle}/${zone}`;
    const isFolder = (path: string): boolean =>
        existsSync(join(root, path)) && statSync(join(root, path)).isDirectory();
    if (!isFolder(zone) && !isFolder(go)) {
        return `refused: ${zone} is no folder of the repository`;
    }
    const found = isFolder(go) ? files(root, go) : [];
    const source = text(root, 'specs/port/untranslated.txt');
    const own = owedIn(source, zone);
    const kept = recordings(root);
    return {
        asked: comparedOf(text(root, 'specs/port/compared.txt')),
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
        passed: ran.filter((one) => one.file.startsWith(`${zone}/`)),
        recorded: kept.lines.map((one) => one.call),
        refused: [...own.refused, ...kept.refused],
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

// value: the brick of a Go test: the folder just under the zone that holds it in the oracle's module, or the zone when it
// holds it directly.
function brickOf(zone: string, path: string): string {
    const [first = '', ...rest] = path.slice(oracle.length + zone.length + 2).split('/');
    return rest.length === 0 ? zone : `${zone}/${first}`;
}

// invariant: a Go test has a twin when a test of its brick ran, passed and asserted, named `test<Name>` alone or
// followed by a colon and what it does; a twin that asserted nothing is named as that, never counted.
function twinless(found: Facts): readonly string[] {
    const owes = new Set(found.owed.map((one) => `${one.path}::${one.name}`));
    return found.goTests.flatMap((one) => {
        const key = `${one.path}::${one.name}`;
        const brick = brickOf(found.zone, one.path);
        const title = twin(one.name);
        const twins = found.passed.filter(
            (ran) =>
                ran.file.startsWith(`${brick}/`) &&
                (ran.name === title || ran.name.startsWith(`${title}:`)),
        );
        if (owes.has(key) || found.dropped.has(key) || twins.some((ran) => ran.assertions > 0)) {
            return [];
        }
        return [
            twins.length === 0
                ? `${key} has no twin \`${title}\` that ran and passed in ${brick}, and no line of untranslated.txt`
                : `${key} has a twin \`${title}\` that asserts nothing`,
        ];
    });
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

function ranOf(found: Facts, ran: Ran): readonly string[] {
    const compared = compares(found).length > 0;
    return [
        ...(ran.tests === 0 ? [] : [`bun test of ${found.zone} exited ${String(ran.tests)}`]),
        ...(!compared || ran.differential === 0
            ? []
            : [`the differential exited ${String(ran.differential ?? 'none: it was not run')}`]),
        ...(!compared || ran.replay === 0
            ? []
            : [
                  `the replay of the recordings exited ${String(ran.replay ?? 'none: it was not run')}`,
              ]),
    ];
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

// invariant: a zone matches when each of the things a machine can hold is whole: every Go test twinned by a test that
// ran, passed and asserted, owed, or dropped by a row of divergences.md; `bun test` of the zone green; every call of the
// zone declared by the port or owed; when the zone has a call it compares, the differential green, each such call asked
// an input the oracle answered, and the replay of the recordings against the port's engine green; and no ceiling raised. What no
// machine holds is printed beside the answer, never counted in it. A ledger line that is no line is a thing missing too.
export function judged(found: Facts, ran: Ran, ceilings: Ceilings): Judged {
    const missing = [
        ...found.refused,
        ...twinless(found),
        ...unknown(found),
        ...askedUnanswered(compares(found), found.asked),
        ...ranOf(found, ran),
        ...ceilingsOf(found, ceilings),
    ];
    const compared = compares(found).length;
    return {
        lines: [
            `${found.zone}: ${String(found.goTests.length)} Go tests, ${String(found.owed.length)} owed in untranslated.txt, ${String(found.calls.length)} calls, ${String(compared)} compared`,
            ...missing.map((one) => `  missing: ${one}`),
            'held by a machine: the replay of the recordings of __legacy__/go/app/specs/recorded_test.go against the port engine (specs/port/replay), each compared call asked its recorded lines, its built inputs and an input the oracle answered',
            'not held by a machine: bun test in the macOS VM, the guards seen red, the reads, typescript check',
            missing.length === 0 ? `${found.zone} matches` : `${found.zone} does not match`,
        ],
        missing,
    };
}
