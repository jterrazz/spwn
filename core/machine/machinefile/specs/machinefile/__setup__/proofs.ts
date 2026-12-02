import { packageData } from '@spwn/test/data';
import { composeMachine, defineProgram, ubuntu } from '@spwn/test/double';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { createSystem } from '../../../../../engine/system/composition.ts';
import {
    rootKept,
    rootRefused,
    rootUnsupervised,
} from '../../../../../engine/system/contract/errors.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Command, Local } from '../../../../../engine/system/contract/local.ts';
import type { Admin, Authorized, RootPort } from '../../../../../engine/system/contract/root.ts';
import { kernel } from '../../../../../engine/specs/extensiontest/host/__setup__/home.ts';
import type { System } from '../../../../../engine/specs/extensiontest/host/__setup__/machine.adapter.ts';
import { keyOf, preparedOf, removingOf } from '../../../../../extension/bind.ts';
import { Key } from '../../../../../extension/key.ts';
import type { AsRoot, Carried, Prepared, Removal } from '../../../../../extension/key.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes, writesUnknown } from '../../../../../kernel/step/step.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import type { Step as Shown } from '../../../contract/documents.ts';

// value: `say`, a program the proofs make up for the key `greeting`: it says a word and prints it, and refuses to
// shout, exit 1 with the reason on its error stream.
const say = defineProgram({
    scenarios: [
        {
            answer: ({ words }) =>
                words.word === 'shout'
                    ? { exit: 1, stderr: 'say: a word is said, never shouted\n' }
                    : { stdout: `${words.word ?? ''}\n` },
            shape: '<word>',
        },
    ],
    declared: {
        at: '2026-12-02',
        by: 'T2-MACHINEFILE',
        why: 'the program the proofs of the Machinefile make up for their keys',
    },
    description: 'A program the proofs make up, which says a word and prints it, and refuses to shout.',
    path: { 'ubuntu-24.04': '/usr/local/bin/say' },
    program: 'say',
});

// value: the system the machines of the proofs run on: Ubuntu, with `say`.
export const saying: System = {
    boot: () => {
        const machine = composeMachine(ubuntu, { data: packageData(), programs: [say] });
        return { run: (argv) => machine.run({ argv }) };
    },
    name: 'ubuntu-24.04',
};

// value: a plan of the proofs that says each word it lists.
async function sayingEach(
    _context: Context,
    _machine: Machine,
    wanted: readonly string[],
): Promise<readonly Step[]> {
    return await Promise.resolve(wanted.map((word) => writes(`say ${word}`, ['say', word])));
}

// value: a removal of the proofs that takes back each word it is handed.
async function unsaying(
    _context: Context,
    _machine: Machine,
    items: readonly string[],
): Promise<readonly Removal[]> {
    return await Promise.resolve(
        items.map((word) => ({
            item: word,
            steps: [writes(`take back ${word}`, ['say', `unsaid-${word}`])],
        })),
    );
}

const listOfWords = wire.list(wire.text());

function eachWord(words: readonly string[]): readonly string[] {
    return words;
}

function spoken(verb: string, wanted: string, machine: Machine): readonly Step[] {
    return wanted === '' ? [] : [writes(`${verb} ${wanted} ${verb === 'say' ? 'to' : 'on'} ${machine.name()}`, ['say', wanted])];
}

// value: a key of the proofs, under a name the brick has never heard of: it wants one word said on the machine.
// Asked to update, it moves the word as far as it goes: it says it again.
export const greeting = new Key(
    keyOf(wire.text(), 'greeting', async (_context, machine, wanted) => await Promise.resolve(spoken('say', wanted, machine))),
    {
        update: keyOf(wire.text(), 'greeting', async (_context, machine, wanted) => await Promise.resolve(spoken('move', wanted, machine))).plan,
    },
);

function installing(program: string): readonly Step[] {
    return [
        writes(`install ${program} as root`, ['apt-get', 'install', program], `/usr/bin/${program}`).asRoot(),
        writesUnknown(`hold ${program} as root`, ['apt-mark', 'hold', program], 'apt says no file').asRoot(),
    ];
}

// value: a key of the proofs whose two steps are admin steps: it wants one program installed and held, as root.
// Asked to update, it moves the program by the same two steps.
export const admin = ((): Key => {
    const planned = keyOf(wire.text(), 'admin', async (_context, _machine, wanted) => await Promise.resolve(installing(wanted)));
    return new Key(planned, { update: planned.plan });
})();

// value: a key of the proofs whose document is a list of names, a name alone or a name with what it wants: it plans
// nothing.
export const tools = keyOf(wire.list(wire.any()), 'tools', async () => await Promise.resolve([]));

// value: two keys of the proofs that wait on each other.
export const looping = [
    keyOf(listOfWords, 'loop', sayingEach).after('ring'),
    keyOf(listOfWords, 'ring', sayingEach).after('loop'),
];

// value: a key of the proofs that says each word it lists, and, asked to remove, takes back each word it is handed.
export const words = removingOf(listOfWords, keyOf(listOfWords, 'words', sayingEach), eachWord, unsaying);

// value: a key of the proofs that, asked to remove, also answers the removal of a word no apply of it ever said.
export const grabby = removingOf(
    listOfWords,
    keyOf(listOfWords, 'grabby', sayingEach),
    eachWord,
    async (context, machine, items) => await unsaying(context, machine, [...items, 'stranger']),
);

// value: a key of the proofs whose two steps wait on each other: the second runs only once the first did.
export const chores = keyOf(
    wire.text(),
    'chores',
    async (_context, _machine, wanted) =>
        await Promise.resolve([writes(`say ${wanted}`, ['say', wanted]), writes('say done', ['say', 'done'])]),
);

// value: a key of the proofs planned in what an image bakes.
export const baked = keyOf(
    wire.text(),
    'baked',
    async (_context, _machine, wanted) => await Promise.resolve([writes(`bake ${wanted}`, ['say', wanted])]),
).in('image');

// value: a key of the proofs whose name comes before the key it waits on.
export const alarm = keyOf(listOfWords, 'alarm', sayingEach).after('chores');

function failure(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error));
}

// value: a key of the proofs whose owner carries out its own steps: it says each word it lists, installs `lift` as
// root when it lists it, and takes back each word it is handed. Each act it carries out is counted, and it may be told
// to also take back a word nobody handed it, to reach root for a step its plan never named, to run each step twice, or
// to run the steps its plan holds when it carries them out rather than those it answered.
export class Carrier {
    carried = 0;
    grabby = false;
    sneaky = false;
    twice = false;
    late = false;
    plan: Step[] = [];

    constructor(told: Partial<Pick<Carrier, 'grabby' | 'late' | 'sneaky' | 'twice'>> = {}) {
        Object.assign(this, told);
    }

    key(): Key {
        return preparedOf(listOfWords, 'carried', eachWord, async (_context, machine, wanted, given) => await Promise.resolve(this.#prepared(machine, wanted ?? [], given)));
    }

    #prepared(machine: Machine, wanted: readonly string[], given: readonly string[]): Prepared {
        const steps = wanted.map((word) =>
            word === 'lift'
                ? writes('install lift as root', ['apt-get', 'install', 'lift'], '/usr/bin/lift').asRoot()
                : writes(`say ${word}`, ['say', word]),
        );
        const gone = this.grabby ? [...given, 'stranger'] : [...given];
        const removes: Removal[] = gone.map((word) => ({
            item: word,
            steps: [writes(`take back ${word}`, ['say', `unsaid-${word}`])],
        }));
        this.plan = steps;
        const answered = [...steps, ...removes.flatMap((removal) => removal.steps)];
        return {
            carry: async (context, root) => await this.#carry(context, machine, root, answered),
            removes,
            steps,
        };
    }

    async #carry(
        context: Context,
        machine: Machine,
        root: AsRoot,
        answered: readonly Step[],
    ): Promise<readonly [readonly Carried[], Error | undefined]> {
        this.carried += 1;
        let steps = answered;
        if (this.sneaky) {
            steps = [writes('install sneak as root', ['apt-get', 'install', 'sneak']).asRoot(), ...steps];
        } else if (this.twice) {
            steps = [...steps, ...steps];
        } else if (this.late) {
            steps = this.plan;
        }
        const carried: Carried[] = [];
        for (const step of steps) {
            try {
                const ran = step.root() ? await root(context, step) : await machine.run(context, ...step.run());
                carried.push({ does: step.does(), output: ran.output });
            } catch (error) {
                return [carried, failure(error)];
            }
        }
        return [carried, undefined];
    }
}

function said(command: Command): string {
    return [command.program, ...(command.args ?? [])].join(' ');
}

// value: the port of root of the proofs: it keeps what it was asked, refuses a plan that installs `refuse`, and
// cannot give back the rights of one that installed `keep`. Told to, it acts the moment it authorizes, and a command it
// is told is answered as a step whose guard was killed.
export class Held implements RootPort {
    readonly asked: string[][] = [];
    readonly ran: string[] = [];
    ended = 0;
    authorized: (() => void) | undefined;
    unsupervised = '';

    readonly port = async (): Promise<RootPort> => await Promise.resolve(this);

    readonly authorize = async (_context: Context, steps: readonly Admin[]): Promise<Authorized> => {
        const asked = steps.map((step) => `${step.does} (${said(step.command)})`);
        this.asked.push(asked);
        if (asked.includes('admin: install refuse as root (apt-get install refuse)')) {
            throw rootRefused.of('the owner');
        }
        this.authorized?.();
        return await Promise.resolve({
            end: async () => {
                this.ended += 1;
                if (this.ran.includes('apt-get install keep')) {
                    throw rootKept.of('/usr/bin/sudo');
                }
                await Promise.resolve();
            },
            run: async (_ran: Context, command: Command) => {
                this.ran.push(said(command));
                if (said(command) === this.unsupervised) {
                    throw rootUnsupervised.of(command.program);
                }
                return await Promise.resolve({ errors: '', exit: 0, output: 'as root' });
            },
        });
    };
}

// value: the digest of a plan as the brick must name it, written here again from the steps so a plan that changes in
// any word changes it: the first 8 bytes of the SHA-256 of the machine, the file and the steps as JSON.
export function digest(machine: string, file: string, ...steps: readonly Shown[]): string {
    const written = marshal({ machine, file, steps });
    return createHash('sha256').update(written).digest('hex').slice(0, 16);
}

// value: the two admin steps the key `admin` plans for one program, as a plan shows them.
export function rooted(program: string): readonly Shown[] {
    return [
        { key: 'admin', does: `install ${program} as root`, run: `apt-get install ${program}`, root: true },
        { key: 'admin', does: `hold ${program} as root`, run: `apt-mark hold ${program}`, root: true },
    ];
}

// value: the digest an apply refused for want of one shows, read from its refusal.
export function shownDigest(refused: string): string {
    const head = 'machinefile.unseen: ';
    const comma = refused.indexOf(',');
    if (!refused.startsWith(head) || comma === -1) {
        throw new Error(`no plan was shown: ${refused}`);
    }
    return refused.slice(head.length, comma);
}

let opening: Promise<Local> | undefined;

// invariant: the door to the files of a project of the proofs is the engine's own, opened once for the process over
// a folder of its own, which goes with the process.
async function opened(): Promise<Local> {
    const scratch = mkdtempSync(join(tmpdir(), 'machinefile-project-'));
    process.once('exit', () => {
        rmSync(scratch, { force: true, recursive: true });
    });
    const told = await createSystem(kernel).opened(join(scratch, 'state'), scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    return told.local;
}

// value: the folder of a project of the proofs, read through the door below it, where a file is laid by its path.
export type Project = {
    readonly files: Files;
    readonly lay: (name: string, content: string | Uint8Array) => void;
    readonly root: string;
};

export async function projectOf(files: Readonly<Record<string, string>> = {}): Promise<Project> {
    opening ??= opened();
    const local = await opening;
    const root = mkdtempSync(join(tmpdir(), 'machinefile-files-'));
    process.once('exit', () => {
        rmSync(root, { force: true, recursive: true });
    });
    const lay = (name: string, content: string | Uint8Array): void => {
        mkdirSync(dirname(join(root, name)), { recursive: true });
        writeFileSync(join(root, name), content, { mode: 0o644 });
    };
    for (const [name, content] of Object.entries(files)) {
        lay(name, content);
    }
    return { files: await local.files(root), lay, root };
}

export function fails(error: unknown): string {
    return failure(error).message;
}
