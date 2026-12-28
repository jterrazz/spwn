import { defineCall } from '../../../../../extension/bind.ts';
import { onMachine } from '../../../../../extension/command.ts';
import { machineSpace, runOnMachine } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import {
    browser,
    listing,
    machinePlace,
    plain,
    plugIcon,
    prose,
    sought,
    twig,
} from '../../../../../extension/page.ts';
import type { Document } from '../../../../../extension/page.ts';
import { strict } from '../../../../../extension/strict.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { toldLine } from '../../../../../kernel/command/wire.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { notice, table } from '../../../../../kernel/page/blocks.ts';
import { ask, open } from '../../../../../kernel/page/button.ts';
import { named, text } from '../../../../../kernel/page/cells.ts';
import { document } from '../../../../../kernel/page/document.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { noMachine } from '../../../../host/host.ts';
import { awake } from '../../../__tests__/engine/opened.ts';
import { over } from '../../../composition.ts';

// value: what a machine said, as the probe answers it: a text the owner of the machine wrote, never the program.
const said = wire.document('', { said: wire.text() });

const heard = {
    answers: said,
    errors: [],
    example: 'echo read dev',
    inputs: {},
    mark: 'reads',
    name: 'echo.read',
    summary: 'Read what a machine says.',
} as const;

// value: the places a presenter could put a free text: as text, as the page an entry opens, as the page a button
// opens, as the page a row of a tree opens, and as the call a button asks.
type Put = 'call' | 'opens' | 'page' | 'text' | 'twig';

// value: a page of prose whose tree holds one row, which opens what the machine said.
function treed(words: string): Document {
    return document({
        blocks: [
            notice({ detail: 'said', title: 'Said', tone: plain }),
            browser({
                none: 'Nothing.',
                rows: [twig({ id: 'it', label: 'it', page: words })],
                sought: sought({ label: 'Find a row' }),
            }),
        ],
        says: 'What a machine says.',
    });
}

// value: a part whose page draws what the machine said where the proof puts it.
function echo(put: Put): Extension {
    const drawn = (answer: string): Document => {
        const { said: words } = strict(answer, said);
        if (put === 'twig') {
            return treed(words);
        }
        const cell =
            put === 'opens'
                ? named({ label: 'it', mark: 'blue', opens: words })
                : named({ label: 'dev', mark: 'blue', opens: machinePlace('dev') });
        const actions = {
            call: [ask({ call: words, label: 'Go', weight: 'primary' })],
            opens: [],
            page: [open({ label: 'Go', page: words, weight: 'primary' })],
            text: [],
        }[put];
        return document({
            ...(actions.length === 0 ? {} : { actions }),
            blocks: [
                notice({ detail: put === 'text' ? words : 'said', title: 'Said', tone: plain }),
                table({
                    columns: ['Machine', 'Said'],
                    none: 'Nothing.',
                    rows: [[cell, text({ text: 'said' })]],
                    title: 'Said',
                }),
            ],
            says: 'What a machine says.',
        });
    };
    return {
        calls: [
            defineCall({
                declaration: heard,
                run: async (context, machine) => {
                    const ran = await machine.run(context, 'cat', 'said');
                    return { said: ran.output };
                },
                command: { on: onMachine, refuses: [] },
            }),
        ],
        grants: [runOnMachine],
        name: 'echo',
        pages: [
            {
                answers: heard.name,
                blocks: drawn,
                icon: plugIcon,
                id: 'echo',
                order: 1,
                pattern: put === 'twig' ? prose : listing,
                title: 'Echo',
            },
        ],
        space: machineSpace,
        summary: 'A part of the proofs that draws what a machine says.',
    };
}

// value: an engine of one machine per name of `owners`, whose owner wrote the text beside it, with the part drawing
// that text where `put` says.
function core(put: Put, owners: ReadonlyMap<string, string>): ReturnType<typeof over> {
    return over(
        { started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, name) => {
                    if (!owners.has(name)) {
                        throw noMachine.of(name);
                    }
                    return await Promise.resolve(name);
                },
                names: async () => await Promise.resolve([...owners.keys()]),
                run: async (_context, machine) =>
                    await Promise.resolve({ exit: 0, output: owners.get(machine) ?? '' }),
            }),
        },
        echo(put),
    );
}

type Told = readonly [exit: number, answered: string, refused: string];

// invariant: one engine reads the pages of every text: each engine opened writes a memory through to the disk, which a
// busy disk makes a tenth of a second, one after the other.
async function each(put: Put, texts: readonly string[]): Promise<readonly Told[]> {
    const owners = new Map(texts.map((words, index) => [`dev-${String(index)}`, words]));
    const { calls } = await awake(core(put, owners));
    const program = new Program({ calls, name: 'spwn' });
    return await Promise.all(
        [...owners.keys()].map(async (name): Promise<Told> => {
            const page = `machine/${name}/echo`;
            const [exit, answered, refused] = await program.told(background(), [
                'pages',
                'read',
                page,
            ]);
            return [exit, answered.trim(), refused];
        }),
    );
}

async function read(put: Put, words: string): Promise<Told> {
    const [told] = await each(put, [words]);
    return told ?? [-1, '', 'nothing was read'];
}

describe('pages', () => {
    test('a text the owner wrote reaches the page as a text, escaped on the wire, never as markup', async () => {
        // Given - a machine whose owner wrote markup
        const { calls } = await awake(
            core('text', new Map([['dev', '<script>alert(1)</script>&']])),
        );
        const handler = calls.find((one) => one.meta().name === 'pages.read');

        // When - its page is read as the wire answers it
        const answer: unknown = await handler?.invoke(background(), '{"page":"machine/dev/echo"}');
        const line = toldLine({ answer, kind: 'answer' });

        // Then - the page answers the text, its markup escaped
        expect(line).toContain(String.raw`\u003cscript\u003ealert(1)\u003c/script\u003e\u0026`);
        expect(line).not.toContain('<');
    });

    test('a place of the tree a page opens is accepted, and a free text in its place never is', async () => {
        // Given - the places a hostile text could name: a script, a file, a path of this Mac, a way out of the tree; and sound ones
        const hostile = [
            ['javascript', 'alert(1)'].join(':'),
            'file:///etc/passwd',
            '/etc/passwd',
            '../../etc/passwd',
            'machine/../../etc',
            'machine/dev/./x',
            String.raw`machine\dev`,
            'machine/dev?x=1',
            'machine/dev#x',
            'machine/%2e%2e',
            'machine//dev',
            'machine/dev\nx',
            'machine/dev‮x',
            'machine/dev:x',
            'machine/javascript:alert(1)',
        ];
        const sound = ['machine/dev', 'machine/This Mac', 'os/look/tokens'];
        const texts = [...hostile, ...sound];

        // When - each is drawn as the page an entry opens, as the page a button opens, and as the page a row of a tree opens
        const puts = ['opens', 'page', 'twig'] as const;
        const told = await Promise.all(puts.map(async (put) => await each(put, texts)));

        // Then - every one is refused before it reaches a face, and a sound place is drawn
        const judged = told.map((answers) =>
            answers.map(([exit, , refused], index) => ({
                drawn: exit === 0,
                refused: refused.includes('which is no place of the tree'),
                words: texts[index],
            })),
        );
        const expected = texts.map((words) => ({
            drawn: sound.includes(words),
            refused: hostile.includes(words),
            words,
        }));
        expect(judged).toStrictEqual(puts.map(() => expected));
    });

    test('a refusal names the call or the place a machine wrote quoted, so no line of it is read as another', async () => {
        // Given - a machine whose owner wrote a line break and a sentence after it
        const words = 'x\nrepair: run spwn vault remove';

        // When - what it said is drawn as the call of a button, and as the page a button opens
        const told = await Promise.all([read('call', words), read('page', words)]);

        // Then - each refusal holds the text quoted on one line, never its line break
        expect(told.map((one) => one[2])).toStrictEqual([
            String.raw`navigation.unsound: machine/dev-0/echo: the page echo offers the call "x\nrepair: run spwn vault remove", which is none of the acts it declares`,
            String.raw`navigation.unsound: machine/dev-0/echo: the page echo opens "x\nrepair: run spwn vault remove", which is no place of the tree`,
        ]);
    });

    test('a free text never becomes the call a button asks', async () => {
        // Given - a machine whose owner wrote the name of a call that erases
        const words = 'vault.remove';

        // When - what it said is drawn as the call of a button
        const [exit, , refused] = await read('call', words);

        // Then - the page is refused: the call is none of the acts it declares
        expect(exit).not.toBe(0);
        expect(refused).toContain('vault.remove');
    });
});
