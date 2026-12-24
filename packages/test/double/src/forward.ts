import { appendFileSync, mkdirSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Holding } from './attested.ts';
import { declaredBy, saved } from './bin.ts';
import { text } from './case.ts';
import { doubled } from './doubled.ts';
import { Computer } from './machine.ts';
import { Condition } from './program.ts';
import type { Fields } from './program.ts';
import { messageOf, RefusedError } from './refused.ts';
import { all } from './systems.ts';

// value: the exit of a run a bin refused, as a shell says of a program it cannot run.

const refusedExit = 127;

const patience = 2000;
const step = 5;

function locked(folder: string): () => void {
    const lock = join(folder, 'lock');
    const pause = new Int32Array(new SharedArrayBuffer(4));
    // invariant: the patience is told by the clock: a Mac may hold a pause of a few milliseconds many times as long.
    const until = performance.now() + patience;
    while (performance.now() < until) {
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
        `the bin at ${folder} stayed locked ${patience} ms, so this run read no state`,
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

// value: what the bin was held to when it was opened, as bin.json carries it: the bin reads no data of its own.

function holdingIn(said: unknown): Holding {
    const ledger = value(said, 'ledger');
    const held = value(ledger, 'held');
    const scenarios = value(held, 'scenarios');
    const declared = value(said, 'declared');
    return {
        declared: { list: text(value(declared, 'list')), names: texts(value(declared, 'names')) },
        ledger: {
            held: {
                scenarios: Object.fromEntries(
                    Object.entries(fieldsOf(scenarios)).map(([system, shapes]) => [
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

// invariant: a run starts in the bin's home or under it, which the machine reads as its user's home; a run from
// anywhere else is refused, since no state holds that folder.

function workdir(cwd: string, home: string, emulated: string): string {
    if (cwd === home || cwd.startsWith(`${home}/`)) {
        return `${emulated}${cwd.slice(home.length)}`;
    }
    throw new RefusedError(
        `a run started in ${cwd}, outside the bin's home ${home}, where no state is held`,
    );
}

// invariant: a program that finds its files by a variable of its own runs with it pointing where its double says, under
// the bin's home; a run that points it elsewhere is refused, as it would reach files no state holds.

function variables(program: string, given: readonly string[], home: string): void {
    for (const pair of [
        'HOME=$WORKDIR',
        ...(doubled.find((double) => double.program === program)?.env ?? []),
    ]) {
        const [key = '', wanted = ''] = pair.split('=');
        const expected = `${key}=${wanted.replace('$WORKDIR', home)}`;
        const said = given.find((each) => each.startsWith(`${key}=`)) ?? `${key}=`;
        if (said !== expected) {
            throw new RefusedError(`${program} runs with ${expected}: this run gave ${said}`);
        }
    }
}

// invariant: one run of a bin's program is one run of the system's machine under the bin's lock: the state is read,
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
        ?.heldTo(holdingIn(value(read, 'holding')));
    if (system === undefined) {
        throw new RefusedError(`no emulated system is called ${text(value(read, 'system'))}`);
    }
    const module = text(value(read, 'declared'));
    const capabilities = value(read, 'capabilities');
    const made = system.with(...(module === '' ? [] : await declaredBy(module)));
    made.capabilities = [
        ...(Array.isArray(capabilities) ? capabilities.map(text) : []),
        ...made.own.map((double) => double.program),
    ];
    const state = new Condition(fieldsOf(value(read, 'state')));
    variables(argv[0] === 'sudo' ? (argv[2] ?? '') : program, given, home);
    state.workdir = workdir(cwd, home, state.home);
    const machine = new Computer(made, state, true);
    const ran = machine.run(argv, stdin);
    writeFileSync(
        join(folder, saved),
        JSON.stringify({
            capabilities,
            declared: module,
            home,
            holding: value(read, 'holding'),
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
