import { appendFileSync, mkdirSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Kit } from './attested.ts';
import { text } from './case.ts';
import { Fake } from './machine.ts';
import { modelled } from './modelled.ts';
import { State } from './program.ts';
import type { Fields } from './program.ts';
import { messageOf, RefusedError } from './refused.ts';
import { all } from './systems.ts';
import { declaredBy, saved } from './world.ts';

// value: the exit of a run a world refused, as a shell says of a program it cannot run.

const refusedExit = 127;

const patience = 2000;
const step = 5;

function locked(folder: string): () => void {
    const lock = join(folder, 'lock');
    const pause = new Int32Array(new SharedArrayBuffer(4));
    for (let waited = 0; waited < patience; waited += step) {
        try {
            mkdirSync(lock);
            return () => {
                rmdirSync(lock);
            };
        } catch {
            Atomics.wait(pause, 0, 0, step);
        }
    }
    throw new RefusedError(
        `the world at ${folder} stayed locked ${patience} ms, so this run read no state`,
    );
}

function value(said: unknown, key: string): unknown {
    return typeof said === 'object' && said !== null
        ? Object.getOwnPropertyDescriptor(said, key)?.value
        : undefined;
}

function fieldsOf(said: unknown): Partial<Fields> {
    return typeof said === 'object' && said !== null
        ? Object.fromEntries(Object.entries(said))
        : {};
}

function texts(said: unknown): string[] {
    return Array.isArray(said) ? said.map(text) : [];
}

// value: what the world was held to when it was opened, as world.json carries it: the shim reads no data of its own.

function kitIn(said: unknown): Kit {
    const ledger = value(said, 'ledger');
    const held = value(ledger, 'held');
    const claims = value(held, 'claims');
    const declared = value(said, 'declared');
    return {
        declared: { list: text(value(declared, 'list')), names: texts(value(declared, 'names')) },
        ledger: {
            held: {
                claims: Object.fromEntries(
                    Object.entries(fieldsOf(claims)).map(([system, shapes]) => [
                        system,
                        texts(shapes),
                    ]),
                ),
                listed: texts(value(held, 'listed')),
            },
            list: text(value(ledger, 'list')),
        },
    };
}

// invariant: a run starts in the world's home or under it, which the machine reads as its user's home; a run from
// anywhere else is refused, since no state holds that folder.

function workdir(cwd: string, home: string, fake: string): string {
    if (cwd === home || cwd.startsWith(`${home}/`)) {
        return `${fake}${cwd.slice(home.length)}`;
    }
    throw new RefusedError(
        `a run started in ${cwd}, outside the world's home ${home}, where no state is held`,
    );
}

// invariant: a program that finds its files by a variable of its own runs with it pointing where its model says, under
// the world's home; a run that points it elsewhere is refused, as it would reach files no state holds.

function variables(program: string, given: readonly string[], home: string): void {
    for (const pair of [
        'HOME=$WORKDIR',
        ...(modelled.find((model) => model.program === program)?.env ?? []),
    ]) {
        const [key = '', wanted = ''] = pair.split('=');
        const expected = `${key}=${wanted.replace('$WORKDIR', home)}`;
        const said = given.find((each) => each.startsWith(`${key}=`)) ?? `${key}=`;
        if (said !== expected) {
            throw new RefusedError(`${program} runs with ${expected}: this run gave ${said}`);
        }
    }
}

// invariant: one run of a world's program is one run of the kit's machine under the world's lock: the state is read,
// the run answered or refused, the state written back and the run counted before the next run reads it.

async function answer(folder: string, words: readonly string[], stdin: string): Promise<number> {
    const [program = '', cwd = '', ...rest] = words;
    const split = rest.indexOf('--');
    const given = rest.slice(0, split);
    const argv = [program, ...rest.slice(split + 1)];
    const read: unknown = JSON.parse(readFileSync(join(folder, saved), 'utf8'));
    const home = text(value(read, 'home'));
    const system = all()
        .find((found) => found.name === text(value(read, 'system')))
        ?.heldTo(kitIn(value(read, 'kit')));
    if (system === undefined) {
        throw new RefusedError(`no fake system is called ${text(value(read, 'system'))}`);
    }
    const module = text(value(read, 'declared'));
    const capabilities = value(read, 'capabilities');
    const made = system.with(...(module === '' ? [] : await declaredBy(module)));
    made.capabilities = [
        ...(Array.isArray(capabilities) ? capabilities.map(text) : []),
        ...made.own.map((model) => model.program),
    ];
    const state = new State(fieldsOf(value(read, 'state')));
    variables(argv[0] === 'sudo' ? (argv[2] ?? '') : program, given, home);
    state.workdir = workdir(cwd, home, state.home);
    const machine = new Fake(made, state, true);
    const ran = machine.run(argv, stdin);
    writeFileSync(
        join(folder, saved),
        JSON.stringify({
            capabilities,
            declared: module,
            home,
            kit: value(read, 'kit'),
            state: { ...machine.state.toJSON(), workdir: made.ground.workdir },
            system: made.name,
        }),
    );
    for (const [log, said] of [
        ['ran', machine.ran],
        ['unattested', machine.unattested],
        ['declared', machine.declared],
    ] as const) {
        appendFileSync(join(folder, log), said.map((line) => `${line}\n`).join(''));
    }
    process.stdout.write(ran.stdout);
    process.stderr.write(ran.stderr);
    return ran.exit;
}

function unlocked(): void {
    return undefined;
}

async function main(folder: string, words: readonly string[]): Promise<number> {
    let release = unlocked;
    try {
        const stdin = process.stdin.isTTY ? '' : await Bun.stdin.text();
        release = locked(folder);
        return await answer(folder, words, stdin);
    } catch (error) {
        appendFileSync(join(folder, 'refused'), `${messageOf(error)}\n`);
        process.stderr.write(`${messageOf(error)}\n`);
        return refusedExit;
    } finally {
        release();
    }
}

const [folder = '', ...words] = process.argv.slice(2);
process.exitCode = await main(folder, words);
