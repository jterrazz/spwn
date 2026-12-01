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
import { Refused } from './systems.ts';
import type { System } from './systems.ts';

// value: the folders a host keeps its programs in, every name of which a world shadows: a program the engine runs by
// its name finds the world's fake, or the world's refusal, and never the host's own.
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

// value: the program every name of a world runs, and the files it keeps between two runs.
const shim = join(import.meta.dir, 'shim.ts');
export const saved = 'world.json';
export const logs = ['ran', 'unattested', 'declared', 'refused'] as const;

// value: what a world's runs did, once it is closed: the claims they answered by, those no real run attested, and those
// of programs the proof declared.
export interface Settled {
    readonly declared: string[];
    readonly ran: string[];
    readonly unattested: string[];
}

// value: one world of fake programs on the PATH, a folder of its own: `path` is the only PATH an engine under proof is
// handed, and `close` settles it.
export interface World {
    close(): Settled;
    readonly folder: string;
    readonly path: string;
}

function names(): Set<string> {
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

// invariant: a world is one implementation of the fake programs, whatever engine runs them: each name of the system,
// of a stand-in the proof declares, and of every program the host keeps, is the same small script, which hands its run
// to the kit's machine of that system from the state the run before it left. So the Go engine and the TypeScript one
// meet the same answers, and a run no model answers fails the proof at `close`, whoever made it.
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
    const declared: readonly Model[] =
        options.declared === undefined
            ? []
            : ((await import(options.declared)) as { models: readonly Model[] }).models;
    const machine = system.with(...declared).boot(options.ground ?? {});
    writeFileSync(
        join(folder, saved),
        JSON.stringify({
            capabilities: system.capabilities,
            declared: options.declared ?? '',
            state: machine.state,
            system: system.name,
        }),
    );
    writeFileSync(
        join(bin, '.shim'),
        `#!/bin/sh\nexec '${process.execPath}' '${shim}' '${folder}' "\${0##*/}" "$@"\n`,
        { mode: 0o755 },
    );
    for (const name of new Set([...names(), ...machine.system.capabilities])) {
        symlinkSync('.shim', join(bin, name));
    }
    return {
        close: () => {
            const settled = {
                declared: lines(folder, 'declared'),
                ran: lines(folder, 'ran'),
                unattested: lines(folder, 'unattested'),
            };
            const refused = lines(folder, 'refused');
            rmSync(folder, { force: true, recursive: true });
            if (refused.length > 0) {
                throw new Refused(
                    `a fake system refused ${refused.length} run${refused.length === 1 ? '' : 's'}: ${refused.join('; ')}`,
                );
            }
            return settled;
        },
        folder,
        path: bin,
    };
}
