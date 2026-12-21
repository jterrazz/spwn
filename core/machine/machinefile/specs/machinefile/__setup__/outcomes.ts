import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { remember } from '../../../../../extension/bind.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { follows } from '../../../contract/documents.ts';
import type { Step as Shown } from '../../../contract/documents.ts';
import {
    admin,
    alarm,
    chores,
    greeting,
    looping,
    machineOf,
    named,
    projectOf,
    tools,
} from './proofs.ts';
import { Held } from './root.adapter.ts';

// value: one outcome of a call asked through the command line: the call, the outcome it proves, the words given after
// `machinefile`, the exit, what it answered and what it refused with.
export type Outcome = readonly [
    call: string,
    outcome: string,
    args: readonly string[],
    exit: number,
    answered: string,
    refused: string,
];

export const badFile = 'machinefile.bad-file: broken.yaml: ';
export const split =
    'machinefile.bad-extends: left.yaml and right.yaml give greeting differently, and neither extends the other';
export const loop = 'machinefile.waits-on-itself: loop -> ring -> loop';
export const noFile = 'machinefile.no-file: absent.yaml';
export const unknownKey = 'machinefile.unknown-key: moat';
export const refusedKey =
    'machinefile.key-refused: greeting: json: the document holds a list, not a text';
export const unreadable = 'machinefile.unreadable: system.outside: ../Machinefile';

function wordsOf(args: string): readonly string[] {
    return args.split(' ');
}

// value: an outcome answered, its words after `machinefile` written as one line, the first naming the call.
export function done(outcome: string, args: string, answered: string): Outcome {
    const words = wordsOf(args);
    return [`machinefile.${words[0] ?? ''}`, outcome, words, 0, `${answered}\n`, ''];
}

// value: an outcome refused, by exit 2 unless told.
export function no(outcome: string, args: string, refused: string, exit = 2): Outcome {
    const words = wordsOf(args);
    return [`machinefile.${words[0] ?? ''}`, outcome, words, exit, '', refused];
}

export function hello(machine: string): Shown {
    return { key: 'greeting', does: `say hello to ${machine}`, run: 'say hello' };
}

export function moved(machine: string, word: string): Shown {
    return { key: 'greeting', does: `move ${word} on ${machine}`, run: `say ${word}` };
}

// value: the refusals every call that reads a file of the project says alike, in the order the tables prove them.
export function unreadables(verb: string): readonly Outcome[] {
    return [
        no('machinefile.no-file', `${verb} absent.yaml`, noFile),
        no('machinefile.bad-file', `${verb} broken.yaml`, badFile),
        no('machinefile.unreadable', `${verb} ../Machinefile`, unreadable),
        no('machinefile.unknown-key', `${verb} stranger.yaml`, unknownKey),
    ];
}

const files = {
    'waiting.yaml': 'alarm: [a]\nchores: hi\n',
    'admin.yaml': 'greeting: hello\nadmin: git\n',
    'refused.yaml': 'greeting: hello\nadmin: refuse\n',
    'kept.yaml': 'admin: keep\n',
    'loose.yaml': 'admin: loose\ngreeting: hello\n',
    Machinefile: 'greeting: hello\n',
    'quiet.yaml': "greeting: ''\n",
    'large.yaml': `greeting: ${'large-'.repeat(400)}\n`,
    'loud.yaml': 'greeting: shout\n',
    'broken.yaml': 'greeting: [\n',
    'stranger.yaml': 'greeting: hello\nmoat: deep\n',
    'near.yaml': 'greting: hello\n',
    'wrong.yaml': 'greeting: [hello]\n',
    'loops.yaml': 'loop: [a]\nring: [b]\n',
    'left.yaml': 'greeting: left\n',
    'right.yaml': 'greeting: right\n',
    'split.yaml': 'extends: [left.yaml, right.yaml]\n',
    'child.yaml': 'extends: Machinefile\nadmin: git\n',
    'tools.yaml':
        "extends: Machinefile\ntools:\n  - git\n  - node: {version: '^22', global: [pnpm]}\n",
};

// value: the ground of the outcome tables: machines held in memory over the files of a project behind the door:
// `dev` follows no file, `lab` follows `Machinefile`, `fen` is made to follow one by its table, and `moss` has a port of
// root whose guard of `apt-get install loose` is killed.
export type Ground = {
    readonly part: Extension;
    readonly machines: ReadonlyMap<string, Machine>;
    readonly root: Held;
    readonly loosened: Held;
};

export async function groundOf(): Promise<Ground> {
    const project = await projectOf(files);
    const root = new Held();
    const loosened = new Held();
    loosened.unsupervised = 'apt-get install loose';
    const keys = [greeting, admin, tools, ...looping, alarm, chores];
    const part = compose(project.files, keys, root.port);
    const moss = machineOf('moss', compose(project.files, keys, loosened.port));
    const machines = new Map<string, Machine>([
        ...['dev', 'lab', 'fen'].map((name): [string, Machine] => [name, machineOf(name, part)]),
        ['moss', moss],
    ]);
    await remember(background(), named(machines, 'lab'), follows, { file: 'Machinefile' });
    return { loosened, machines, part, root };
}

// value: each outcome asked of its machine, in order: what did not answer exactly, and the outcomes proven, each as its
// call and its outcome. A `bad-file` refusal is proven by its head, the parser's words after it being its own.
export async function asked(
    ground: Ground,
    table: readonly Outcome[],
): Promise<readonly [wrong: readonly string[], proven: ReadonlySet<string>]> {
    const proven = new Set<string>();
    const wrong: string[] = [];
    for (const [call, outcome, args, exit, answered, refused] of table) {
        const machine = named(ground.machines, args[2] ?? '');
        const [told, said, failed] = await machine.command('machinefile', ...args);
        const tail = outcome === 'machinefile.bad-file' && failed.startsWith(badFile);
        if (told !== exit || said !== answered || (failed !== refused && !tail)) {
            wrong.push(
                `${call}, ${outcome}: exit ${String(told)}, answered ${said}, refused ${failed}`,
            );
        }
        proven.add(`${call} ${outcome}`);
    }
    return [wrong, proven];
}

// value: each declared outcome of the calls named that the table did not prove: done, a confirmation asked for when
// the call confirms, and every mode it declares.
export function unprovenOf(
    ground: Ground,
    proven: ReadonlySet<string>,
    calls: readonly string[],
): readonly string[] {
    const dev = named(ground.machines, 'dev');
    return (ground.part.calls ?? []).flatMap((bound) => {
        const meta = bound(dev).meta();
        if (!calls.includes(meta.name)) {
            return [];
        }
        const declared = [
            'done',
            ...(meta.confirms ? ['confirmation.needed'] : []),
            ...meta.errors.map((mode) => mode.code),
        ];
        return declared
            .filter((outcome) => !proven.has(`${meta.name} ${outcome}`))
            .map((outcome) => `${meta.name} ${outcome}`);
    });
}
