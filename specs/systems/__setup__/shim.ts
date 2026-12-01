import { appendFileSync, mkdirSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { State } from './program.ts';
import type { Fields, Model } from './program.ts';
import { Machine, named, Refused } from './systems.ts';
import { saved } from './world.ts';

// value: the exit of a run a world refused, as a shell says a program it cannot run.
const refusedExit = 127;

// value: how long a run waits for the one before it to leave the state, and how often it looks.
const patience = 30_000;
const step = 5;

interface Saved {
    readonly capabilities: string[];
    readonly declared: string;
    readonly state: Fields;
    readonly system: string;
}

function locked(folder: string): () => void {
    const lock = join(folder, 'lock');
    const pause = new Int32Array(new SharedArrayBuffer(4));
    for (let waited = 0; waited < patience; waited += step) {
        try {
            mkdirSync(lock);
            return () => rmdirSync(lock);
        } catch {
            Atomics.wait(pause, 0, 0, step);
        }
    }
    throw new Refused(`the world at ${folder} stayed locked ${patience} ms`);
}

// invariant: one run of a world's program is one run of the kit's machine, under the world's lock: the state is read,
// the run answered or refused, the state written back, and the run counted, before the next run reads it.
async function answer(folder: string, argv: readonly string[]): Promise<number> {
    const read = JSON.parse(readFileSync(join(folder, saved), 'utf8')) as Saved;
    const system = named(read.system);
    if (system === undefined) {
        throw new Refused(`no fake system is called ${read.system}`);
    }
    const declared: readonly Model[] =
        read.declared === ''
            ? []
            : ((await import(read.declared)) as { models: readonly Model[] }).models;
    const made = system.with(...declared);
    made.capabilities = read.capabilities.concat(declared.map((model) => model.program));
    const machine = new Machine(made, new State(read.state), true);
    const given = machine.run(argv);
    writeFileSync(join(folder, saved), JSON.stringify({ ...read, state: machine.state }));
    for (const [log, said] of [
        ['ran', machine.ran],
        ['unattested', machine.unattested],
        ['declared', machine.declared],
    ] as const) {
        for (const line of said) {
            appendFileSync(join(folder, log), `${line}\n`);
        }
    }
    process.stdout.write(given.stdout);
    process.stderr.write(given.stderr);
    return given.exit;
}

async function main(folder: string, argv: readonly string[]): Promise<number> {
    const release = locked(folder);
    try {
        return await answer(folder, argv);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        appendFileSync(join(folder, 'refused'), `${message}\n`);
        process.stderr.write(`${message}\n`);
        return refusedExit;
    } finally {
        release();
    }
}

const [folder = '', ...argv] = process.argv.slice(2);
process.exitCode = await main(folder, argv);
