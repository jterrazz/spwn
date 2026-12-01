import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Model } from './program.ts';
import { RefusedError } from './refused.ts';
import type { System } from './systems.ts';

// value: the folders a host keeps its programs in, every name of which a world shadows, so a program run by its name
// finds the world's fake or its refusal, never the host's own.

const hostFolders = [
    '/usr/local/sbin',
    '/usr/local/bin',
    '/usr/sbin',
    '/usr/bin',
    '/sbin',
    '/bin',
    '/opt/homebrew/bin',
    '/opt/homebrew/sbin',
];

const shim = join(import.meta.dir, 'shim.ts');
export const saved = 'world.json';

export interface Settled {
    readonly declared: string[];
    readonly ran: string[];
    readonly unattested: string[];
}

// value: one world of fake programs on the PATH, a folder of its own: `path` is the only PATH an engine under proof is
// handed, and `close` settles it.

export interface World {
    readonly close: () => Settled;
    readonly folder: string;
    readonly path: string;
}

function hostNames(): Set<string> {
    const found = new Set<string>();
    for (const folder of hostFolders) {
        try {
            for (const name of readdirSync(folder)) {
                found.add(name);
            }
        } catch {
            continue;
        }
    }
    return found;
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

// value: the models a module of stand-ins declares, as its `models` export.

export async function declaredBy(module: string): Promise<readonly Model[]> {
    const loaded: unknown = await import(module);
    const said: unknown =
        typeof loaded === 'object' && loaded !== null
            ? Object.getOwnPropertyDescriptor(loaded, 'models')?.value
            : undefined;
    if (!Array.isArray(said)) {
        throw new RefusedError(`${module} declares no models`);
    }
    return said.filter(
        (model): model is Model =>
            typeof model === 'object' && model !== null && 'program' in model && 'claims' in model,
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
    if (refused.length > 0) {
        const runs = refused.length === 1 ? 'run' : 'runs';
        throw new RefusedError(
            `a fake system refused ${refused.length} ${runs}: ${refused.join('; ')}`,
        );
    }
    return settled;
}

// invariant: a world is one implementation of the fake programs, whatever engine runs them: each name of the system,
// of a stand-in the proof declares, and of every program the host keeps, is one script, which hands the run to the
// kit's machine from the state the run before it left; a run no model answers fails the proof at `close`.

export async function world(
    system: System,
    options: {
        readonly declared?: string;
        readonly ground?: Readonly<Record<string, string>>;
    } = {},
): Promise<World> {
    const folder = mkdtempSync(join(tmpdir(), 'spwn-world-'));
    const bin = join(folder, 'bin');
    mkdirSync(bin);
    const declared = options.declared === undefined ? [] : await declaredBy(options.declared);
    const machine = system.with(...declared).boot(options.ground ?? {});
    const kept = {
        capabilities: system.capabilities,
        declared: options.declared ?? '',
        state: machine.state,
        system: system.name,
    };
    writeFileSync(join(folder, saved), JSON.stringify(kept));
    writeFileSync(
        join(bin, '.shim'),
        `#!/bin/sh\nexec '${process.execPath}' '${shim}' '${folder}' "\${0##*/}" "$@"\n`,
        { mode: 0o755 },
    );
    for (const name of new Set([
        ...hostNames(),
        ...system.capabilities,
        ...declared.map((model) => model.program),
    ])) {
        symlinkSync('.shim', join(bin, name));
    }
    return { close: () => settle(folder), folder, path: bin };
}
