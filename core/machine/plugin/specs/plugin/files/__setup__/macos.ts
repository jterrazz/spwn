import {
    chmodSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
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
import { shell } from '../../__setup__/shell.ts';
import { stdinOf, wordsOf } from '../../__setup__/stdin.ts';
import { home, owner, plugin } from './home.ts';

// value: a `defaults` of the proofs, on the PATH before the system's: each key a pair of files under the home, read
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

// value: a `killall` that ends nothing, on the PATH before the system's: the Dock of the computer that runs the proof
// is never restarted.
const ended = '#!/bin/sh\nexit 0\n';

export function mac(): string {
    const at = home();
    mkdirSync(join(at, '.bin'));
    writeFileSync(join(at, '.bin/defaults'), fake);
    chmodSync(join(at, '.bin/defaults'), 0o755);
    writeFileSync(join(at, '.bin/killall'), ended, { mode: 0o755 });
    return at;
}

export function pathOf(at: string): string {
    return `${at}/.bin:/usr/bin:/bin`;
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
    path = pathOf(at),
): Promise<readonly Given[]> {
    const machine = shell(at, path);
    const read = await homeOf(background(), machine, filePaths([{ manifest, name: as.plugin }]));
    const found = marksOf(read);
    const seen = await defaultsOf(background(), machine, defaultKeys([{ manifest }], found));
    return defaultSteps(as, manifest, seen, found);
}

export function run(at: string, step: readonly string[] | Step): number {
    return Bun.spawnSync(wordsOf(step), {
        ...stdinOf(step),
        cwd: at,
        env: { HOME: at, PATH: pathOf(at) },
        stderr: 'pipe',
        stdout: 'pipe',
    }).exitCode;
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
    const read = await homeOf(background(), shell(at, pathOf(at)), [`${marks}/*`]);
    return defaultTakings(name, marksOf(read)).map(({ step }) => run(at, step));
}

// value: one plan of several plugins, as the engine makes it: the home and the defaults read once, then each
// plugin's steps in turn, the keys an earlier one writes handed to the next by that one read (`claimed`).
export async function plannedTogether(
    at: string,
    given: readonly (readonly [typeof owner, Pick<Manifest, 'contents' | 'defaults' | 'files'>])[],
): Promise<readonly Given[]> {
    const machine = shell(at, pathOf(at));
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
