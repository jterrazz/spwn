import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Named, Untranslated } from './ledger.ts';

function holds(root: string, path: string): string | undefined {
    const file = join(root, path);
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

function escaped(name: string): string {
    return name.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

// value: how a test file of each language declares a test of a name: `test('<name>'` (or `it`, `test.each(...)`) in
// TypeScript, `func Test<Name>(` in Go, `#[test] fn <name>(` in Rust, and a fixture of the rules' bites by the rule
// it `breaks`.
function declares(path: string, name: string): RegExp | undefined {
    const quoted = String.raw`(['"\x60])${escaped(name)}\1`;
    if (/\.test\.tsx?$/u.test(path)) {
        return new RegExp(String.raw`\b(?:test|it)(?:\.each[\s\S]*?\))?\(\s*${quoted}`, 'u');
    }
    if (path.startsWith('specs/architecture/bites/__fixtures__/') && path.endsWith('.ts')) {
        return new RegExp(String.raw`\bbreaks:\s*${quoted}`, 'u');
    }
    if (path.endsWith('_test.go') && name.startsWith('Test')) {
        return new RegExp(String.raw`^func ${escaped(name)}\(`, 'mu');
    }
    if (path.endsWith('_test.rs') || path.includes('/tests/')) {
        return new RegExp(String.raw`#\[test\]\s*\n\s*fn ${escaped(name)}\(`, 'u');
    }
    return undefined;
}

// value: the folder of the ledgers, whose files never stand for a test.
const ledgers = 'specs/port/';

// invariant: a test is held when a test file of the repository, never a ledger, declares a test of its very name.
export function held(root: string, given: readonly Named[]): readonly string[] {
    return given.flatMap((one) => {
        const text = holds(root, one.path);
        if (text === undefined) {
            return [`${one.path} is no file of the repository`];
        }
        const declared = declares(one.path, one.name);
        if (one.path.startsWith(ledgers) || declared === undefined) {
            return [`${one.path} is no test file a ledger may name`];
        }
        return declared.test(text) ? [] : [`${one.path} declares no test named \`${one.name}\``];
    });
}

// value: the path a line of `untranslated.txt` names for a file the oracle's engine leaves in its home and the port's
// does not yet: `differential::<path from the home>`, which the differential holds, never a file of the repository.
export const leftBy = 'differential';

// value: the path a line of `untranslated.txt` names for a call the oracle composes and the port does not declare
// yet: `call::<name>`, which the differential holds to both lists, never a file of the repository.
export const callBy = 'call';

// value: the floors of the port: the calls the differential compares may only rise, and the lines of
// `untranslated.txt` only fall, each written as `<what> <count>` in `floors.txt`.
export type Floors = { readonly compared: number; readonly untranslated: number };

export function floors(text: string): Floors | string {
    const read = new Map(
        text
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => {
                const [what = '', count = ''] = line.split(' ');
                return [what, /^\d+$/u.test(count) ? Number(count) : Number.NaN] as const;
            }),
    );
    const compared = read.get('compared') ?? Number.NaN;
    const owing = read.get('untranslated') ?? Number.NaN;
    return read.size === 2 && Number.isInteger(compared) && Number.isInteger(owing)
        ? { compared, untranslated: owing }
        : 'floors.txt is two lines, `compared <count>` and `untranslated <count>`';
}

// invariant: a ratchet only tightens: fewer calls compared, or more lines untranslated, than the floors fail; more
// calls compared, or fewer lines untranslated, fail too until the floors are written again at the new count.
export function ratcheted(kept: Floors, now: Floors): readonly string[] {
    return [
        ...(now.compared < kept.compared
            ? [
                  `${String(now.compared)} calls are compared, below the floor of ${String(kept.compared)}`,
              ]
            : []),
        ...(now.compared > kept.compared
            ? [
                  `${String(now.compared)} calls are compared: raise the floor of ${String(kept.compared)} to them`,
              ]
            : []),
        ...(now.untranslated > kept.untranslated
            ? [
                  `${String(now.untranslated)} lines are untranslated, above the floor of ${String(kept.untranslated)}`,
              ]
            : []),
        ...(now.untranslated < kept.untranslated
            ? [
                  `${String(now.untranslated)} lines are untranslated: lower the floor of ${String(kept.untranslated)} to them`,
              ]
            : []),
    ];
}

// invariant: the floors only ratchet from the base branch: the calls compared never fall below what the base keeps, and
// the lines untranslated never rise above it.
export function loosened(base: Floors, now: Floors): readonly string[] {
    return [
        ...(now.compared < base.compared
            ? [
                  `the floor of calls compared fell from ${String(base.compared)} to ${String(now.compared)}`,
              ]
            : []),
        ...(now.untranslated > base.untranslated
            ? [
                  `the floor of untranslated lines rose from ${String(base.untranslated)} to ${String(now.untranslated)}`,
              ]
            : []),
    ];
}

// value: whether a file holds what a line of `untranslated.txt` names: a Go test file its test function,
// `func Test<Name>(`, at the start of a line; a file that is no Go and no ledger the name in quotes.
function names(path: string, name: string, text: string): boolean {
    if (path.endsWith('.go')) {
        return (
            path.endsWith('_test.go') &&
            name.startsWith('Test') &&
            new RegExp(String.raw`^func ${escaped(name)}\(`, 'mu').test(text)
        );
    }
    return !path.startsWith(ledgers) && text.includes(`"${name}"`);
}

// invariant: a line is owed when its file holds the test it names, and the lot that owes it is a lot of the plan
// not yet merged; a file left and a call are the differential's to hold, which fails on one no longer owed.
export function owed(
    root: string,
    lines: readonly Untranslated[],
    plan: ReadonlySet<string>,
    merged: ReadonlySet<string> = new Set(),
): readonly string[] {
    return lines.flatMap((one) => {
        const standing =
            one.path === leftBy ||
            (one.path === callBy && /^[a-z]+\.[a-z-]+$/u.test(one.name)) ||
            names(one.path, one.name, holds(root, one.path) ?? '');
        const missing = standing
            ? []
            : [`${one.path} holds no ${one.path.endsWith('.go') ? 'Go test' : 'line'} ${one.name}`];
        const where = `untranslated.txt:${String(one.line)}: ${one.name} is owed by ${one.owner}`;
        const unplanned = merged.has(one.owner)
            ? [`${where}, a lot already merged`]
            : plan.has(one.owner)
              ? []
              : [`${where}, which is no lot of the plan`];
        return [...missing, ...unplanned];
    });
}
