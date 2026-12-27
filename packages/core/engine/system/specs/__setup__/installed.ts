import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { constants } from 'node:os';
import { dirname, join } from 'node:path';

import { background } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { createSystem, realKernel } from '../../composition.ts';
import type { System } from '../../contract/local.ts';
import { ending } from '../../internal/infrastructure/local/__tests__/__setup__/ending.ts';

// value: a program of the suite as a stand-in of the shell, written for the run: it says what it is told with the
// shell's own words, and runs nothing of the computer but the shell.
export type Program = {
    readonly echoes?: string;
    readonly exits?: number;
    readonly fails?: string;
    readonly floods?: boolean;
    readonly interrupted?: boolean;
    readonly reads?: boolean;
    readonly says?: string;
};

function script(program: Program): string {
    return `${[
        '#!/bin/sh',
        ...(program.says === undefined ? [] : [`printf '%s' '${program.says}'`]),
        ...(program.fails === undefined ? [] : [`printf '%s' '${program.fails}' >&2`]),
        ...(program.echoes === undefined ? [] : [`printf '%s' "\${${program.echoes}-unset}"`]),
        ...(program.reads === true
            ? [`while IFS= read -r line || [ -n "$line" ]; do printf '%s' "$line"; done`]
            : []),
        ...(program.floods === true ? ["while :; do printf 'spwn spwn spwn spwn '; done"] : []),
        ...(program.interrupted === true ? ['kill -INT $$'] : []),
        `exit ${String(program.exits ?? 0)}`,
    ].join('\n')}\n`;
}

export const context = background();

// value: the system over the real kernel, as a shipped program composes it.
export function realSystem(): System {
    return createSystem(realKernel(ending));
}

// value: the real system, but for a disk that is full once so many writes were made on it, or another refusal of a write.
export function filling(writes: number, errno: number = constants.errno.ENOSPC): System {
    const kernel = realKernel(ending);
    let made = 0;
    const write: typeof kernel.boot.write = async (...given) => {
        made += 1;
        return made > writes ? { errno } : await kernel.boot.write(...given);
    };
    return createSystem({ ...kernel, boot: { ...kernel.boot, write } });
}

// value: the code of the failure an act threw, empty when it threw none.
export async function code(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

// value: folders of the test's own, taken from what the test hands it: the system's temporary one for a bare test, its
// cell or its contract for a test of the real system; and the readers of their pipes, each taken away when the test ends, so a test that fails
// leaves no reader waiting on a pipe nobody opens.
export class Places {
    readonly #folder: (name: string) => string;
    readonly #made: string[] = [];
    readonly #readers: Bun.Subprocess[] = [];

    constructor(folder: (name: string) => string) {
        this.#folder = folder;
    }

    place(): string {
        const made = this.#folder('spwn-runner');
        this.#made.push(made);
        return made;
    }

    adopt(made: string): void {
        this.#made.push(made);
    }

    reader(pipe: string): Bun.Subprocess {
        const reading = Bun.spawn(['cat', pipe], { stdout: 'ignore' });
        this.#readers.push(reading);
        return reading;
    }

    end(): void {
        for (const reading of this.#readers.splice(0)) {
            reading.kill('SIGKILL');
        }
        for (const made of this.#made.splice(0)) {
            rmSync(made, { force: true, recursive: true });
        }
    }
}

// value: what a chain of a cell or a contract hands a test of the real system: folders of its own on a real file system.
export interface Folders {
    readonly folder: (name: string) => string;
}

// invariant: the places an act took and the readers of their pipes are taken away when the act ends, however it ends,
// so a chain that failed leaves no reader waiting on a pipe nobody opens.
export async function inPlaces<Value>(
    folders: Folders,
    act: (places: Places) => Promise<Value>,
): Promise<Value> {
    const places = new Places(folders.folder);
    try {
        return await act(places);
    } finally {
        places.end();
    }
}

export function install(at: string, body: string): void {
    mkdirSync(dirname(at), { mode: 0o755, recursive: true });
    writeFileSync(at, body, { mode: 0o755 });
    chmodSync(at, 0o755);
}

export function pipes(...paths: readonly string[]): void {
    const made = Bun.spawnSync(['mkfifo', '-m', '600', ...paths]);
    if (made.exitCode !== 0) {
        throw new Error(`mkfifo: ${made.stderr.toString()}`);
    }
}

// value: the programs the contract suite installs, by the folder and the name they are found at, under a place of its
// own.
export const suite: Readonly<Record<string, Program>> = {
    'first/echoes': { echoes: 'HOME' },
    'first/fails': { exits: 3, fails: 'no\n', says: 'up\n' },
    'first/floods': { floods: true },
    'first/given': { echoes: 'GIVEN' },
    'first/greets': { says: 'hello\n' },
    'first/interrupted': { interrupted: true },
    'first/reads': { reads: true },
    'first/talks': { says: 'a'.repeat(64) },
    'second/greets': { says: 'the second\n' },
};

export function installed(
    places: Places,
    programs: Readonly<Record<string, Program>> = suite,
): string {
    const place = places.place();
    for (const [at, program] of Object.entries(programs)) {
        install(join(place, at), script(program));
    }
    return place;
}
