import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { heldFolder } from '../../run/folder.ts';
import { doubled } from './doubled.ts';
import { hostNames } from './hosts.ts';
import type { Double } from './program.ts';
import { RefusedError } from './refused.ts';
import type { System } from './systems.ts';

const forwarder = join(import.meta.dir, 'forward.ts');
export const saved = 'bin.json';

// value: the mark a throwaway guest carries, which the real runner writes and no machine of the owner holds; a bin
// handed to a built engine runs only where it is.

export const guestMarker = '/var/tmp/spwn-proof-guest';

// value: what the marker of a throwaway guest says, as P/toolkit/t0/BENCHES.md writes it: the guest's name, one of
// the two the owner's rulings name or `tour-mac`, which the owner named on 2026-12-23 for the proofs on a Mac, and the
// lot that marked it.

const marked =
    /^(?<name>tmp-bench3|tmp-desktop1-build|tour-mac) throwaway guest, marked for T0-KIT by amendment 10, \d{4}-\d{2}-\d{2}\n?$/u;

// value: the guest a marker names, none when its words are not those of a throwaway guest.
export function guestNamed(words: string): string | undefined {
    return marked.exec(words)?.groups?.name;
}

// value: what the marker of a throwaway runner of GitHub says, in the words `packages/test/cell/src/linux/marker.regex`
// takes it by. The owner agreed to that one name on 2026-12-23, so that the suites of a guest run on every change and
// not only on the day of a tour. They count on a runner GitHub hosts alone, which is gone after its job: on a person's
// machine, or on a runner somebody hosts, the same words mark nothing.
const runner =
    /^github-actions throwaway runner, marked for TIER-R by amendment 61, \d{4}-\d{2}-\d{2}\n?$/u;

function hosted(env: Readonly<Record<string, string | undefined>>): boolean {
    return env.GITHUB_ACTIONS === 'true' && env.RUNNER_ENVIRONMENT === 'github-hosted';
}

// value: whether a marker is the one of a runner GitHub hosts, read on such a runner.
export function onRunner(
    marker: string,
    env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
    return existsSync(marker) && runner.test(readFileSync(marker, 'utf8')) && hosted(env);
}

export function guest(
    marker: string,
    env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
    if (!existsSync(marker)) {
        return false;
    }
    return guestNamed(readFileSync(marker, 'utf8')) !== undefined || onRunner(marker, env);
}

// value: the programs the Go oracle runs by a path of its own, which never meet a bin's PATH, read from its code:
// `/usr/bin/ssh` (core/machine/machine/internal/infrastructure/replaced, app/cli reach), `/usr/bin/security` (vault's
// keychain), `/usr/bin/sudo` and `/bin/sh` (the root plan seam), `/usr/bin/sandbox-exec` (cells), `/usr/bin/codesign`
// and `/usr/bin/open` (the app and its upgrade). A proof of a built engine on a bin says nothing of their runs.

export const pinned = [
    '/usr/bin/ssh',
    '/usr/bin/security',
    '/usr/bin/sudo',
    '/usr/bin/sandbox-exec',
    '/usr/bin/codesign',
    '/usr/bin/open',
    '/bin/sh',
];

export interface Settled {
    readonly declared: string[];
    readonly ran: string[];
    readonly unattested: string[];
}

// value: one bin of emulated programs on the PATH, a folder of its own: `path` is the only PATH an engine under proof is
// handed, `home` the folder it runs from and is handed as its home, and `close` settles it.

export interface Bin {
    readonly close: () => Settled;
    readonly folder: string;
    readonly home: string;
    readonly path: string;
}

const open = new Set<string>();

// value: the bins a proof opened and never closed, each taken away as it is read.

export function unclosed(): string[] {
    const left = [...open];
    for (const folder of left) {
        rmSync(folder, { force: true, recursive: true });
        open.delete(folder);
    }
    return left;
}

function lines(folder: string, log: string): string[] {
    try {
        return readFileSync(join(folder, log), 'utf8')
            .split('\n')
            .filter((line) => line !== '');
    } catch {
        return [];
    }
}

// value: the doubles a module of stand-ins declares, as its `doubles` export.

export async function declaredBy(module: string): Promise<readonly Double[]> {
    const loaded: unknown = await import(module);
    const said: unknown =
        typeof loaded === 'object' && loaded !== null
            ? Object.getOwnPropertyDescriptor(loaded, 'doubles')?.value
            : undefined;
    if (!Array.isArray(said)) {
        throw new RefusedError(`${module} declares no doubles`);
    }
    return said.filter(
        (double): double is Double =>
            typeof double === 'object' &&
            double !== null &&
            'program' in double &&
            'scenarios' in double,
    );
}

function settle(folder: string): Settled {
    const settled = {
        declared: lines(folder, 'declared'),
        ran: lines(folder, 'ran'),
        unattested: lines(folder, 'unattested'),
    };
    const refused = lines(folder, 'refused');
    rmSync(folder, { force: true, recursive: true });
    open.delete(folder);
    if (refused.length > 0) {
        const runs = refused.length === 1 ? 'run' : 'runs';
        throw new RefusedError(
            `an emulated system refused ${refused.length} ${runs}: ${refused.join('; ')}`,
        );
    }
    return settled;
}

// value: the variables a double finds its files by, each named once: the script of a bin hands each to the bin.

const variables = [
    ...new Set(
        doubled.flatMap((double) => (double.env ?? []).map((pair) => pair.split('=')[0] ?? '')),
    ),
];

function script(folder: string): string {
    const handed = ['HOME', ...variables].map((name) => `"${name}=\${${name}-}"`).join(' ');
    return `#!/bin/sh\nexec '${process.execPath}' '${forwarder}' '${folder}' "\${0##*/}" "$PWD" ${handed} -- "$@"\n`;
}

// invariant: a bin is one implementation of the emulated programs, whatever engine runs them: each name a host keeps,
// each program doubled for any system, and each stand-in the proof declares, is one script that hands the run, its
// folder, its stdin and its double's variables to the system's machine, from the state the run before it left; a run no
// double answers fails the proof at `close`, or at the end of its test if it is never closed. A program the engine runs
// by a pinned path (`pinned`) never meets it, so a bin opens only in a marked throwaway guest, but for a proof that
// says it hands the bin to scripts of its own alone (`scripted`).

export async function bin(
    system: System,
    options: {
        readonly declared?: string;
        readonly ground?: Readonly<Record<string, string>>;
        readonly scripted?: boolean;
    } = {},
): Promise<Bin> {
    if (options.scripted !== true && !guest(guestMarker)) {
        throw new RefusedError(
            `a bin handed to a built engine runs only in a throwaway guest whose ${guestMarker} says so: run it on tmp-bench4 or tmp-desktop1-build, by make guest-adapters`,
        );
    }
    const declared = options.declared === undefined ? [] : await declaredBy(options.declared);
    const machine = system.with(...declared).boot(options.ground ?? {});
    const folder = heldFolder('spwn-bin-');
    open.add(folder);
    const executables = join(folder, 'bin');
    const home = join(folder, 'home');
    mkdirSync(executables);
    mkdirSync(home);
    const kept = {
        capabilities: system.capabilities,
        declared: options.declared ?? '',
        home,
        holding: { declared: system.declared, ledger: system.attestation },
        state: machine.state,
        system: system.name,
    };
    writeFileSync(join(folder, saved), JSON.stringify(kept));
    writeFileSync(join(executables, '.bin'), script(folder), { mode: 0o755 });
    const names = [
        ...hostNames(),
        ...doubled.map((double) => double.program),
        'sudo',
        ...declared.map((double) => double.program),
    ];
    for (const name of new Set(names)) {
        symlinkSync('.bin', join(executables, name));
    }
    return { close: () => settle(folder), folder, home, path: executables };
}
