import { mkdtempSync, realpathSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../../../kernel/step/step.ts';
import type { Manifest } from '../../../../../../plugin/manifest.ts';
import { homeOf } from '../../../../internal/application/agentry.ts';
import {
    filePaths,
    fileRemovals,
    fileSteps,
    takingPaths,
} from '../../../../internal/application/filing.ts';
import { acted } from '../../../../internal/application/giving.ts';
import { asUser } from '../../../../internal/application/guarding.ts';
import type { Given } from '../../../../internal/domain/agented.ts';
import { isSaid } from '../../../../internal/domain/agented.ts';
import { loadedAt, markersOf } from '../../../../internal/domain/filed.ts';
import { escalates } from '../../__setup__/guard.ts';
import { shell } from '../../__setup__/shell.ts';
import { stdinOf, wordsOf } from '../../__setup__/stdin.ts';

const path = '/usr/bin:/bin';
export const plugin = '@fleet/shell-prompt';
export const owner = { plugin, sum: `sha256:${'a'.repeat(64)}` };
export const [begin, end] = markersOf(plugin);
export const roots: string[] = [];

export function modeOf(at: string, rel: string): number {
    return statSync(join(at, rel)).mode % 0o1000;
}

export function at2(index: number): string {
    return loadedAt(plugin, `f${String(index)}`);
}

export function home(): string {
    const made = mkdtempSync(join(tmpdir(), 'files-border-'));
    const root = realpathSync(made);
    roots.push(root);
    return root;
}

export function manifestOf(
    files: NonNullable<Manifest['files']>,
    texts: readonly string[],
): Pick<Manifest, 'contents' | 'files'> {
    return { contents: texts.map((text) => new TextEncoder().encode(text)), files };
}

// value: one plan of the plugin's files on the home, as the engine makes it: the home read, then its steps.
export async function planned(
    at: string,
    manifest: Pick<Manifest, 'contents' | 'files'>,
    as = owner,
): Promise<readonly Given[]> {
    const read = await homeOf(
        background(),
        shell(at, path),
        filePaths([{ manifest, name: as.plugin }]),
    );
    return fileSteps(as, manifest, read);
}

// value: one plan of several plugins' files on the home, as the engine makes it: the home read once, then each
// plugin's steps in turn, a merge reading the file as the merges before it leave it.
export async function plannedTogether(
    at: string,
    given: readonly (readonly [typeof owner, Pick<Manifest, 'contents' | 'files'>])[],
): Promise<readonly Given[]> {
    const read = await homeOf(
        background(),
        shell(at, path),
        filePaths(given.map(([as, manifest]) => ({ manifest, name: as.plugin }))),
    );
    const merges = new Map();
    return given.flatMap(([as, manifest]) => fileSteps(as, manifest, read, merges));
}

// value: each step of a plan of the zsh plugin's files on the home.
export async function runsOf(at: string, as = owner): Promise<readonly Step[]> {
    const steps = await planned(at, zsh, as);
    return steps.map((one) => one.step);
}

export function run(at: string, step: readonly string[] | Step): number {
    return (
        Bun.spawnSync(wordsOf(step), {
            ...stdinOf(step),
            cwd: '/',
            env: { HOME: at, PATH: path },
            stderr: 'pipe',
            stdout: 'pipe',
        }).exitCode ?? -1
    );
}

// value: the plan carried: every step that is no notice run in order, its exits; and what the plan only said.
export async function applied(
    at: string,
    manifest: Pick<Manifest, 'contents' | 'files'>,
    as = owner,
): Promise<{ readonly exits: readonly number[]; readonly said: readonly string[] }> {
    const steps = await planned(at, manifest, as);
    return {
        exits: steps.filter((one) => !isSaid(one.step)).map((one) => run(at, one.step)),
        said: steps.filter((one) => isSaid(one.step)).map((one) => one.step.does()),
    };
}

export async function removed(at: string, name = plugin): Promise<readonly number[]> {
    const read = await homeOf(background(), shell(at, path), takingPaths());
    return fileRemovals(name, read).map((step) => run(at, step));
}

export const zsh = manifestOf(
    [{ from: 'files/zshrc.zsh', 'include-in': '~/.zshrc' }],
    ['export EDITOR=zed\n'],
);

// value: what the guard of a plan's user steps answers for the steps given, as a carry asks it before anything runs,
// with the guard of the proofs, which judges as the one of `packages/core/engine/system` only the core is handed: nothing, or
// the refusal it throws.
export function guarded(steps: readonly Given[], as = owner): string {
    try {
        asUser({ escalates }, acted(as.plugin, steps).acts);
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}
