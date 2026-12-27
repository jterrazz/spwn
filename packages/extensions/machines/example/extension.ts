import {
    configurationOf,
    defineCall,
    defineConfiguration,
    defineExtension,
    defineKey,
    defineKind,
    document,
    entriesOf,
    failed,
    historyOf,
    listing,
    machinePlace,
    machineSpace,
    Mode,
    named,
    notice,
    onMachine,
    plain,
    plugIcon,
    remember,
    runOnMachine,
    strict,
    table,
    text,
    wire,
    writes,
} from '@spwn/core/extension';
import type { Cell, Context, Document, Extension, Machine, Step } from '@spwn/core/extension';

// value: the entries the specimen ships under `store/greeting/`, as `packages/extensions/machines/example/store/greeting/` holds them.
const shipped: ReadonlyMap<string, Uint8Array> = new Map([
    ['hello.yaml', new TextEncoder().encode('kind: greeting\nsays: hello\n')],
]);

const greeting = wire.document('', { name: wire.text(), says: wire.text() });

const note = wire.document('', {
    answer: wire.text(),
    greeting: wire.text(),
    machine: wire.text(),
    word: wire.text(),
});

const moment = wire.document('', { at: wire.text() });

const missed = wire.document('', { code: wire.text(), why: wire.text() });

const scopedNote = wire.document('', {
    answer: wire.sometimes(note),
    missed: wire.sometimes(missed),
    target: wire.text(),
});

const scopedNotes = wire.document('', {
    rows: wire.list(scopedNote),
    scope: wire.text(),
    span: wire.sometimes(wire.text()),
});

const section = defineConfiguration({
    fields: {
        word: {
            default: 'welcome',
            help: "the word the specimen says beside the machine's own",
            json: 'word',
            kind: 'text',
        },
        token: {
            help: 'a secret the specimen holds and never shows',
            json: 'token',
            kind: 'text',
            secret: true,
        },
    },
    summary: 'How the specimen runs.',
});

const unanswered = new Mode({
    code: 'example.unanswered',
    repair: 'check that the machine is running, then read again',
    type: failed,
    when: 'the machine did not answer the specimen',
});

const read = {
    answers: note,
    errors: [unanswered],
    example: 'example read dev',
    inputs: {},
    mark: 'reads',
    name: 'example.read',
    summary: 'Read the word of welcome of a machine, beside the greeting the specimen ships.',
} as const;

const welcome = ['motd'];

const greetings = 'greetings';

// value: the presenter of the specimen: the answer of its call, folded into one notice.
function drawn(raw: string): Document {
    const answered = strict(raw, note);
    return document({
        blocks: [notice({ detail: answered.answer, title: 'Welcome', tone: plain })],
        says: 'The word of welcome of a machine.',
    });
}

// value: the presenter of the specimen over every machine: one row per machine, its word of welcome or why it has
// none.
function everywhere(scoped: string): Document {
    const answered = strict(scoped, scopedNotes);
    const rows = answered.rows.map((row): readonly Cell[] => {
        let said = text({ text: 'not read' });
        if (row.answer !== undefined) {
            said = text({ text: row.answer.answer });
        } else if (row.missed !== undefined) {
            said = text({ quiet: true, text: row.missed.why });
        }
        return [named({ label: row.target, mark: 'blue', opens: machinePlace(row.target) }), said];
    });
    return document({
        blocks: [
            table({
                columns: ['Machine', 'Word'],
                none: 'No machine is listed.',
                rows,
                title: 'Welcome',
            }),
        ],
        says: 'The word of welcome of every machine.',
    });
}

async function greet(context: Context, machine: Machine, at: Date): Promise<void> {
    await remember(context, machine, greetings, {
        at: at.toISOString().replace(/\.\d{3}Z$/u, 'Z'),
    });
}

async function greeted(context: Context, machine: Machine): Promise<string> {
    const kept = await historyOf(moment, context, machine, greetings);
    const last = kept.at(-1);
    return last === undefined
        ? 'never greeted'
        : `${String(kept.length)} greetings kept, the last at ${last.at}`;
}

async function answer(
    context: Context,
    machine: Machine,
): Promise<{ answer: string; greeting: string; machine: string; word: string }> {
    let found: readonly { readonly name: string; readonly says: string }[];
    let ran: { readonly output: string };
    try {
        found = await entriesOf(greeting, context, machine, 'greeting');
        ran = await machine.run(context, ...welcome);
    } catch (error) {
        throw unanswered.because(machine.name(), error);
    }
    return {
        machine: machine.name(),
        greeting: found[0]?.says ?? '',
        answer: ran.output.trim(),
        word: configurationOf(section, machine).word,
    };
}

async function plan(
    _context: Context,
    _machine: Machine,
    wanted: string,
): Promise<readonly Step[]> {
    return await Promise.resolve(wanted === '' ? [] : [writes(`say ${wanted}`, welcome)]);
}

async function welcomed(
    context: Context,
    machine: Machine,
): Promise<readonly { readonly repair: string; readonly says: string }[]> {
    const ran = await machine.run(context, ...welcome);
    return ran.exit === 0
        ? []
        : [{ repair: 'give it a `motd`', says: `${machine.name()} has no word of welcome` }];
}

// value: the specimen: one contribution to every concept of the API, as small as each can be, ported from
// `packages/extensions/machines/example/extension.go` and written against `@spwn/core/extension` alone. The proofs of the core run on
// it, so that none of them names an extension a program ships.
export function example(): Extension {
    return defineExtension({
        calls: [
            defineCall({
                declaration: read,
                run: answer,
                command: { on: onMachine, refuses: ['example.unanswered'] },
            }),
        ],
        checks: [{ name: 'welcomed', read: welcomed }],
        configuration: section,
        grants: [runOnMachine],
        histories: [
            {
                description: 'The greetings the specimen said on a machine.',
                keeps: 2,
                name: greetings,
            },
        ],
        jobs: [
            { every: 60, name: 'greet', run: greet, why: 'the specimen says its greeting again' },
        ],
        keys: [defineKey({ name: 'example', wanted: wire.text(), plan })],
        kinds: [defineKind({ name: 'greeting', document: greeting, shipped })],
        name: 'example',
        pages: [
            {
                answers: read.name,
                blocks: drawn,
                brief: greeted,
                every: everywhere,
                icon: plugIcon,
                id: 'example',
                order: 7,
                pattern: listing,
                title: 'Example',
            },
        ],
        space: machineSpace,
        summary: 'The smallest extension that gives one of everything.',
    });
}
