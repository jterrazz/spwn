import {
    bind,
    configurationOf,
    configured,
    entriesOf,
    historyOf,
    keyOf,
    kindOf,
    remember,
} from '../../../../extension/bind.ts';
import { onMachine } from '../../../../extension/command.ts';
import { machineSpace, runOnMachine } from '../../../../extension/extension.ts';
import type { Extension } from '../../../../extension/extension.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { listing, machinePlace, plain, plugIcon } from '../../../../extension/page.ts';
import type { Cell, Document } from '../../../../extension/page.ts';
import { strict } from '../../../../extension/strict.ts';
import { failed, writes } from '../../../../extension/vocabulary.ts';
import type { Step } from '../../../../extension/vocabulary.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { Mode } from '../../../../kernel/failure/mode.ts';
import { notice, table } from '../../../../kernel/page/blocks.ts';
import { named, text } from '../../../../kernel/page/cells.ts';
import { document } from '../../../../kernel/page/document.ts';
import { wire } from '../../../../kernel/schema/schema.ts';

// value: the entries the specimen ships under `store/greeting/`, as `extensions/example/store/greeting/` holds them.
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

const scopedNotes = wire.document('', {
    rows: wire.list(
        wire.document('', {
            answer: wire.sometimes(note),
            missed: wire.sometimes(wire.document('', { code: wire.text(), why: wire.text() })),
            target: wire.text(),
        }),
    ),
    scope: wire.text(),
});

const section = configured(
    {
        word: { default: 'welcome', help: "the word the specimen says beside the machine's own", json: 'word', kind: 'text' },
        token: { help: 'a secret the specimen holds and never shows', json: 'token', kind: 'text', secret: true },
    },
    'How the specimen runs.',
);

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
function drawn(answer: string): Document {
    const answered = strict(answer, note);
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
        blocks: [table({ columns: ['Machine', 'Word'], none: 'No machine is listed.', rows, title: 'Welcome' })],
        says: 'The word of welcome of every machine.',
    });
}

async function greet(context: Context, machine: Machine, at: Date): Promise<void> {
    await remember(context, machine, greetings, { at: at.toISOString().replace(/\.\d{3}Z$/u, 'Z') });
}

async function greeted(context: Context, machine: Machine): Promise<string> {
    const kept = await historyOf(moment, context, machine, greetings);
    const last = kept.at(-1);
    return last === undefined ? 'never greeted' : `${String(kept.length)} greetings kept, the last at ${last.at}`;
}

async function answer(context: Context, machine: Machine): Promise<{ answer: string; greeting: string; machine: string; word: string }> {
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

async function plan(_context: Context, _machine: Machine, wanted: string): Promise<readonly Step[]> {
    return await Promise.resolve(wanted === '' ? [] : [writes(`say ${wanted}`, welcome)]);
}

async function welcomed(context: Context, machine: Machine): Promise<readonly { readonly repair: string; readonly says: string }[]> {
    const ran = await machine.run(context, ...welcome);
    return ran.exit === 0 ? [] : [{ repair: 'give it a `motd`', says: `${machine.name()} has no word of welcome` }];
}

// value: the specimen: one contribution to every concept of the API, as small as each can be, ported from
// `extensions/example/extension.go`. The proofs of the host run on it, so that none of them names an extension a
// program ships; the product's own `extensions/example` is ported once the API is exported to the extensions.
export function example(): Extension {
    return {
        calls: [bind(read, answer)],
        checks: [{ name: 'welcomed', read: welcomed }],
        commands: [{ call: read.name, on: onMachine, refuses: ['example.unanswered'] }],
        configuration: section,
        grants: [runOnMachine],
        histories: [{ description: 'The greetings the specimen said on a machine.', keeps: 2, name: greetings }],
        jobs: [{ name: 'greet', run: greet }],
        keys: [keyOf(wire.text(), 'example', plan)],
        kinds: [kindOf(greeting, 'greeting', shipped)],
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
    };
}
