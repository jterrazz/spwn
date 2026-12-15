import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { divergences, untranslated } from '../../__setup__/ledger.ts';
import type { Named, Untranslated } from '../../__setup__/ledger.ts';
import { oracle, oracleFiles, oracleText } from '../../__setup__/oracle.ts';
import { askedUnanswered, comparedOf } from './lines.ts';
import type { Asking } from './lines.ts';
import { callBy } from './owing.ts';
import { recordings } from './recordings.ts';
import type { Case } from './report.ts';
import { twinless } from './twins.ts';

// value: what the repository holds of one zone: its Go tests, the tests of its TypeScript that ran and passed, its lines
// of `untranslated.txt`, the calls its Go declares, the calls the port declares and the calls `untranslated.txt` owes
// (the differential compares those of the first the second holds), the calls the recorded lines of the desktop ask, and
// the lines the differential last asked each call it compares, as `compared.txt` keeps them.
export type Facts = {
    readonly asked: ReadonlyMap<string, readonly Asking[]>;
    readonly bound: ReadonlySet<string>;
    readonly bricks: ReadonlySet<string>;
    readonly calls: readonly string[];
    readonly declared: ReadonlySet<string>;
    readonly dropped: ReadonlySet<string>;
    readonly goTests: readonly Named[];
    readonly owedCalls: ReadonlySet<string>;
    readonly owed: readonly Untranslated[];
    readonly passed: readonly Case[];
    readonly passedOnMac: readonly Case[] | undefined;
    readonly recorded: readonly string[];
    readonly refused: readonly string[];
    readonly systems: ReadonlyMap<string, System>;
    readonly zone: string;
};

// value: the system a Go test file runs on: macOS alone, Linux alone, or any, by its name's suffix or its build line.
export type System = 'any' | 'darwin' | 'linux';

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

// invariant: `go test` never builds a folder named testdata, so a Go file there (a harness lays it into a package) is
// no Go test and no call of its zone.
const skipped = new Set(['.artifacts', '.git', 'node_modules', 'testdata']);
const calledOf = /^\s*Name:\s+"(?<call>[a-z-]+\.[a-z-]+)"/gmu;
// invariant: a Go test is a `func Test…` at the start of a line; `TestMain(m *testing.M)`, the harness `go test` runs
// a package's tests under, is none.
const testOf = /^func (?<name>Test\w+)\((?!\w+ \*testing\.M\))/gmu;
const buildOf = /^\/\/go:build (?<system>darwin|linux)\s*$/mu;

function systemOf(path: string, source: string): System {
    if (path.endsWith('_darwin_test.go')) {
        return 'darwin';
    }
    if (path.endsWith('_linux_test.go')) {
        return 'linux';
    }
    const built = buildOf.exec(source)?.groups?.system;
    return built === 'darwin' || built === 'linux' ? built : 'any';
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
    return oracleText(root, path) ?? '';
}

// value: the files of the oracle under a folder, from the tree or the frozen index, those under a skipped folder left out.
function goFiles(root: string, folder: string): readonly string[] {
    const frozen = oracleFiles(root, folder);
    return frozen === undefined
        ? files(root, folder)
        : frozen.filter((one) => !one.split('/').some((part) => skipped.has(part)));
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
    const oracleHolds = isFolder(go) || oracleFiles(root, go) !== undefined;
    if (!isFolder(zone) && !oracleHolds) {
        return `refused: ${zone} is no folder of the repository`;
    }
    const found = oracleHolds ? goFiles(root, go) : [];
    const source = text(root, 'specs/port/untranslated.txt');
    const own = owedIn(source, zone);
    const kept = recordings(root);
    return {
        asked: comparedOf(text(root, 'specs/port/compared.txt')),
        bound: new Set(),
        bricks: new Set(
            (isFolder(zone) ? files(root, zone) : [])
                .filter((one) => one.endsWith('/brick.yaml'))
                .map((one) => one.slice(0, -'/brick.yaml'.length)),
        ),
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
        passedOnMac: undefined,
        recorded: kept.lines.map((one) => one.call),
        refused: [...own.refused, ...kept.refused],
        systems: new Map(
            found
                .filter((one) => one.endsWith('_test.go'))
                .map((one): [string, System] => [one, systemOf(one, text(root, one))]),
        ),
        zone,
    };
}

// value: the facts of a zone with the tests that passed on macOS, read from the report of the same run in the macOS VM.
export function withMac(found: Facts, onMac: readonly Case[]): Facts {
    return { ...found, passedOnMac: onMac.filter((one) => one.file.startsWith(`${found.zone}/`)) };
}

// value: the calls the command line binds alone (plan amendment 82), declared by the port and never compared.
export function withBound(found: Facts, bound: readonly string[]): Facts {
    return { ...found, bound: new Set(bound) };
}

function lineCount(count: number): string {
    return `${String(count)} ${count === 1 ? 'line' : 'lines'}`;
}

// value: the calls of a zone the differential compares, which it runs for.
export function compares(found: Facts): readonly string[] {
    return found.calls.filter((one) => found.declared.has(one));
}

function unknown(found: Facts): readonly string[] {
    return found.calls
        .filter(
            (one) => !found.declared.has(one) && !found.bound.has(one) && !found.owedCalls.has(one),
        )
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
