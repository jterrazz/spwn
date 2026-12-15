import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { filesAt } from '../../../../../engine/specs/extensiontest/__setup__/home.ts';
import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine as Proved } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { defineKey, Key } from '../../../../../extension/key.ts';
import type { Removal } from '../../../../../extension/key.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes, writesUnknown } from '../../../../../kernel/step/step.ts';
import type { Step } from '../../../../../kernel/step/step.ts';
import type { Step as Shown } from '../../../contract/documents.ts';

// value: the words the keys of the proofs say, each also taken back.
const vocabulary = [
    'a',
    'b',
    'base',
    'crust',
    'deep',
    'done',
    'hello',
    'hi',
    'left',
    'mid',
    'ring',
    'right',
    'same',
    'there',
];

// value: a machine of the proofs held in memory, which answers `say`, a program the proofs make up for their keys: it
// says a word of theirs and prints it, `unsaid-<word>` included, and refuses to shout, exit 1 with the reason; any
// other command answers 127, as a shell does for a program it does not have.
export function machineOf(name: string, part: Extension): Proved {
    const machine = newMachine(name, part).answer(
        'say: a word is said, never shouted\n',
        1,
        'say',
        'shout',
    );
    for (const word of [
        ...vocabulary,
        ...vocabulary.map((one) => `unsaid-${one}`),
        'unsaid-stranger',
    ]) {
        machine.answer(`${word}\n`, 0, 'say', word);
    }
    return machine;
}

export function named(machines: ReadonlyMap<string, Proved>, name: string): Proved {
    const machine = machines.get(name);
    if (machine === undefined) {
        throw new Error(`the proof holds no machine ${name}`);
    }
    return machine;
}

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

export const listOfWords = wire.list(wire.text());

export function eachWord(words: readonly string[]): readonly string[] {
    return words;
}

function spoken(verb: string, wanted: string, machine: Machine): readonly Step[] {
    return wanted === ''
        ? []
        : [
              writes(`${verb} ${wanted} ${verb === 'say' ? 'to' : 'on'} ${machine.name()}`, [
                  'say',
                  wanted,
              ]),
          ];
}

// value: a key of the proofs, under a name the brick has never heard of: it wants one word said on the machine.
// Asked to update, it moves the word as far as it goes: it says it again.
function greeter(verb: string): Key {
    return defineKey({
        name: 'greeting',
        plan: async (_context, machine, wanted) =>
            await Promise.resolve(spoken(verb, wanted, machine)),
        wanted: wire.text(),
    });
}

export const greeting = new Key(greeter('say'), { update: greeter('move').plan });

function installing(program: string): readonly Step[] {
    return [
        writes(
            `install ${program} as root`,
            ['apt-get', 'install', program],
            `/usr/bin/${program}`,
        ).asRoot(),
        writesUnknown(
            `hold ${program} as root`,
            ['apt-mark', 'hold', program],
            'apt says no file',
        ).asRoot(),
    ];
}

// value: a key of the proofs whose two steps are admin steps: it wants one program installed and held, as root.
// Asked to update, it moves the program by the same two steps.
export const admin = ((): Key => {
    const planned = defineKey({
        name: 'admin',
        wanted: wire.text(),
        plan: async (_context, _machine, wanted) => await Promise.resolve(installing(wanted)),
    });
    return new Key(planned, { update: planned.plan });
})();

// value: a key of the proofs whose document is a list of names, a name alone or a name with what it wants: it plans
// nothing.
export const tools = defineKey({
    name: 'tools',
    wanted: wire.list(wire.any()),
    plan: async () => await Promise.resolve([]),
});

// value: two keys of the proofs that wait on each other.
export const looping = [
    defineKey({ name: 'loop', wanted: listOfWords, plan: sayingEach, after: ['ring'] }),
    defineKey({ name: 'ring', wanted: listOfWords, plan: sayingEach, after: ['loop'] }),
];

// value: a key of the proofs that says each word it lists, and, asked to remove, takes back each word it is handed.
export const words = defineKey({
    name: 'words',
    wanted: listOfWords,
    plan: sayingEach,
    items: eachWord,
    remove: unsaying,
});

// value: a key of the proofs that, asked to remove, also answers the removal of a word no apply of it ever said.
export const grabby = defineKey({
    name: 'grabby',
    wanted: listOfWords,
    plan: sayingEach,
    items: eachWord,
    remove: async (context, machine, items) =>
        await unsaying(context, machine, [...items, 'stranger']),
});

// value: a key of the proofs whose two steps wait on each other: the second runs only once the first did.
export const chores = defineKey({
    name: 'chores',
    wanted: wire.text(),
    plan: async (_context, _machine, wanted) =>
        await Promise.resolve([
            writes(`say ${wanted}`, ['say', wanted]),
            writes('say done', ['say', 'done']),
        ]),
});

// value: a key of the proofs planned in what an image bakes.
export const imaged = defineKey({
    name: 'baked',
    wanted: wire.text(),
    plan: async (_context, _machine, wanted) =>
        await Promise.resolve([writes(`bake ${wanted}`, ['say', wanted])]),
    phase: 'image',
});

// value: a key of the proofs whose name comes before the key it waits on.
export const alarm = defineKey({
    name: 'alarm',
    wanted: listOfWords,
    plan: sayingEach,
    after: ['chores'],
});

// value: a key of the proofs whose one step says each word it lists as one word of its command, a word that holds a
// space included.
export const argvs = defineKey({
    name: 'argvs',
    wanted: listOfWords,
    plan: async (_context, _machine, wanted) =>
        await Promise.resolve([writes('say them', ['say', ...wanted])]),
});

function digested(
    what: 'plan' | 'update',
    machine: string,
    file: string,
    steps: readonly Shown[],
): string {
    const written = marshal({
        machine,
        file,
        what,
        steps: steps.map((one) => ({ ...one, run: one.run.split(' ') })),
    });
    return createHash('sha256').update(written).digest('hex').slice(0, 16);
}

// value: the digest of a plan as the brick names it, written again here, each shown command cut at its spaces.
export function digest(machine: string, file: string, ...steps: readonly Shown[]): string {
    return digested('plan', machine, file, steps);
}

// value: the digest of an update, as `digest` writes an apply's: the call is part of the bytes.
export function updateDigest(machine: string, file: string, ...steps: readonly Shown[]): string {
    return digested('update', machine, file, steps);
}

// value: the two admin steps the key `admin` plans for one program, as a plan shows them.
export function rooted(program: string): readonly Shown[] {
    return [
        {
            key: 'admin',
            does: `install ${program} as root`,
            run: `apt-get install ${program}`,
            root: true,
        },
        {
            key: 'admin',
            does: `hold ${program} as root`,
            run: `apt-mark hold ${program}`,
            root: true,
        },
    ];
}

// value: what a listing says the last night left on the first file it lists, none when it says nothing.
export function leftOf(listed: string): unknown {
    const read: unknown = JSON.parse(listed);
    const files: unknown = typeof read === 'object' && read !== null ? Reflect.get(read, 'files') : [];
    const first: unknown = Array.isArray(files) ? files[0] : undefined;
    return typeof first === 'object' && first !== null ? Reflect.get(first, 'left') : undefined;
}

// value: what a command answered on its error output: the last of its exit, its output and its error output.
export function refusedOf(answer: readonly [number, string, string]): string {
    return answer[2];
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

// value: the folder of a project of the proofs, read through the engine's own door below it, where a file is laid by
// its path.
export type Project = {
    readonly files: Files;
    readonly lay: (name: string, content: string | Uint8Array) => void;
    readonly root: string;
};

export async function projectOf(files: Readonly<Record<string, string>> = {}): Promise<Project> {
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
    return { files: await filesAt(root), lay, root };
}

export function fails(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
