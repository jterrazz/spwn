import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../../../kernel/step/step.ts';
import type { Default, Manifest } from '../../../../../../plugin/manifest.ts';
import { homeOf } from '../../../../internal/application/agentry.ts';
import {
    defaultKeys,
    defaultsOf,
    defaultSteps,
    defaultTakings,
} from '../../../../internal/application/defaulting.ts';
import { filePaths, marksOf } from '../../../../internal/application/filing.ts';
import type { Given } from '../../../../internal/domain/agented.ts';
import { isSaid } from '../../../../internal/domain/agented.ts';
import { marks } from '../../../../internal/domain/filed.ts';
import { finding, shell } from '../../__setup__/shell.ts';
import { stdinOf, wordsOf } from '../../__setup__/stdin.ts';
import { home, owner, plugin } from './home.ts';

// value: a `defaults` of the proofs, in the folder that stands for the system's: each key a pair of files under the home, read
// and written as macOS's own answers, a bool read back as `1` or `0`.
const fake = [
    '#!/bin/sh',
    's="$HOME/.fake-defaults"; c=$1; d=$2; k=$3',
    'case $c in',
    '  read-type) [ -f "$s/$d/$k.t" ] || { echo "does not exist" >&2; exit 1; }',
    '    case $(cat "$s/$d/$k.t") in bool) echo "Type is boolean";; int) echo "Type is integer";; float) echo "Type is float";; string) echo "Type is string";; *) echo "Type is array";; esac ;;',
    '  read) [ -f "$s/$d/$k.v" ] || exit 1; cat "$s/$d/$k.v" ;;',
    `  write) mkdir -p "$s/$d"; t=$(printf '%s' "$4" | cut -c2-) v=$5`,
    '    if [ "$t" = bool ]; then if [ "$v" = true ]; then v=1; else v=0; fi; fi',
    `    printf '%s\\n' "$t" > "$s/$d/$k.t"; printf '%s\\n' "$v" > "$s/$d/$k.v" ;;`,
    '  delete) rm -f "$s/$d/$k.t" "$s/$d/$k.v" ;;',
    '  *) exit 2 ;;',
    'esac',
].join('\n');

// value: a `killall` that ends nothing, in that same folder: the Dock of the computer that runs the proof is never
// restarted.
const ended = '#!/bin/sh\nexit 0\n';

// value: a program of the person under a name of the system's, which says it ran and fails.
const theirs = '#!/bin/sh\nbasename "$0" >> "$HOME/.theirs-ran"\nexit 9\n';

export function mac(): string {
    const at = home();
    mkdirSync(join(at, '.bin'));
    mkdirSync(join(at, '.theirs'));
    writeFileSync(join(at, '.bin/defaults'), fake, { mode: 0o755 });
    writeFileSync(join(at, '.bin/killall'), ended, { mode: 0o755 });
    for (const name of ['defaults', 'killall']) {
        writeFileSync(join(at, '.theirs', name), theirs, { mode: 0o755 });
    }
    return at;
}

// value: the PATH of the person, whose own `defaults` and `killall` come before the system's.
function theirPath(at: string): string {
    return `${at}/.theirs:/usr/bin:/bin`;
}

// value: the programs of the person that ran in the system's place, by name.
export function theirsRun(at: string): readonly string[] {
    const said = join(at, '.theirs-ran');
    return existsSync(said) ? readFileSync(said, 'utf8').trim().split('\n') : [];
}

const ends = '/usr/bin/killall ';

// invariant: the words of Spwn's own run on the fake Mac alone: the folders a script names, and the `killall` a restart
// names, are replaced by the fake Mac's, and words that name neither are refused, so no proof writes a setting or ends
// the Dock of the computer that runs it.
export function onFake(
    at: string,
    words: readonly string[],
    folders = `${at}/.bin:/usr/bin:/bin`,
): readonly string[] {
    return words.some((word) => word.startsWith(ends))
        ? words.map((word) => word.replace(ends, () => `'${at}/.bin/killall' `))
        : finding(words, folders);
}

// value: the fake Mac as the machine a plan reads.
export function fakeMac(at: string, folders?: string): Parameters<typeof homeOf>[1] {
    const own = shell(at, theirPath(at));
    return {
        ...own,
        run: async (context, ...words) => await own.run(context, ...onFake(at, words, folders)),
    };
}

export function held(at: string, domain: string, key: string): string {
    const file = join(at, '.fake-defaults', domain, `${key}.v`);
    return existsSync(join(at, '.fake-defaults', domain, `${key}.t`))
        ? `${readFileSync(join(at, '.fake-defaults', domain, `${key}.t`), 'utf8').trim()} ${readFileSync(file, 'utf8').trim()}`
        : 'none';
}

export function set(
    at: string,
    [domain, key, type, value]: readonly [string, string, string, string],
): void {
    mkdirSync(join(at, '.fake-defaults', domain), { recursive: true });
    writeFileSync(join(at, '.fake-defaults', domain, `${key}.t`), `${type}\n`);
    writeFileSync(join(at, '.fake-defaults', domain, `${key}.v`), `${value}\n`);
}

export function manifestOf(
    defaults: readonly Default[],
): Pick<Manifest, 'contents' | 'defaults' | 'files'> {
    return { defaults };
}

export async function planned(
    at: string,
    manifest: Pick<Manifest, 'contents' | 'defaults' | 'files'>,
    as = owner,
    folders?: string,
): Promise<readonly Given[]> {
    const machine = fakeMac(at, folders);
    const read = await homeOf(background(), machine, filePaths([{ manifest, name: as.plugin }]));
    const found = marksOf(read);
    const seen = await defaultsOf(background(), machine, defaultKeys([{ manifest }], found));
    return defaultSteps(as, manifest, seen, found);
}

export function run(at: string, step: readonly string[] | Step): number {
    return (
        Bun.spawnSync([...onFake(at, wordsOf(step))], {
            ...stdinOf(step),
            cwd: at,
            env: { HOME: at, PATH: theirPath(at) },
            stderr: 'pipe',
            stdout: 'pipe',
        }).exitCode ?? -1
    );
}

export async function applied(
    at: string,
    manifest: Pick<Manifest, 'contents' | 'defaults' | 'files'>,
    as = owner,
): Promise<{ readonly exits: readonly number[]; readonly said: readonly string[] }> {
    const steps = await planned(at, manifest, as);
    return {
        exits: steps.filter((one) => !isSaid(one.step)).map((one) => run(at, one.step)),
        said: steps.filter((one) => isSaid(one.step)).map((one) => one.step.does()),
    };
}

export async function removed(at: string, name = plugin): Promise<readonly number[]> {
    const read = await homeOf(background(), fakeMac(at), [`${marks}/*`]);
    return defaultTakings(name, marksOf(read)).map(({ step }) => run(at, step));
}

// value: one plan of several plugins, as the engine makes it: the home and the defaults read once, then each
// plugin's steps in turn, the keys an earlier one writes handed to the next by that one read (`claimed`).
export async function plannedTogether(
    at: string,
    given: readonly (readonly [typeof owner, Pick<Manifest, 'contents' | 'defaults' | 'files'>])[],
): Promise<readonly Given[]> {
    const machine = fakeMac(at);
    const manifests = given.map(([as, manifest]) => ({ manifest, name: as.plugin }));
    const read = await homeOf(background(), machine, filePaths(manifests));
    const found = marksOf(read);
    const seen = await defaultsOf(background(), machine, defaultKeys(manifests, found));
    return given.flatMap(([as, manifest]) => defaultSteps(as, manifest, seen, found));
}

export function markNames(at: string): readonly string[] {
    return existsSync(join(at, marks)) ? readdirSync(join(at, marks)) : [];
}

export const other = { plugin: '@fleet/other-prefs', sum: `sha256:${'b'.repeat(64)}` };

export function keyOf(value: string): Default {
    return { domain: 'com.example', key: 'k', type: 'string', value };
}

export const autohide: Default = {
    domain: 'com.apple.dock',
    key: 'autohide',
    restarts: 'Dock',
    type: 'bool',
    value: 'true',
};
export const tilesize: Default = {
    domain: 'com.apple.dock',
    key: 'tilesize',
    restarts: 'Dock',
    type: 'int',
    value: '48',
};
export const scaling: Default = {
    domain: 'NSGlobalDomain',
    key: 'com.apple.mouse.scaling',
    type: 'float',
    value: '0.5',
};
