import { bind } from '../../../../../extension/bind.ts';
import { onMachine } from '../../../../../extension/command.ts';
import { machineSpace, runOnMachine } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { listing, machinePlace, plain, plugIcon } from '../../../../../extension/page.ts';
import type { Document } from '../../../../../extension/page.ts';
import { strict } from '../../../../../extension/strict.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { notice, table } from '../../../../../kernel/page/blocks.ts';
import { ask, open } from '../../../../../kernel/page/button.ts';
import { named, text } from '../../../../../kernel/page/cells.ts';
import { document } from '../../../../../kernel/page/document.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { noMachine } from '../../../../host/host.ts';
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
// opens, and as the call a button asks.
type Put = 'call' | 'opens' | 'page' | 'text';

// value: a part whose page draws what the machine said where the proof puts it.
function echo(put: Put): Extension {
    const drawn = (answer: string): Document => {
        const { said: words } = strict(answer, said);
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
                table({ columns: ['Machine', 'Said'], none: 'Nothing.', rows: [[cell, text({ text: 'said' })]], title: 'Said' }),
            ],
            says: 'What a machine says.',
        });
    };
    return {
        calls: [
            bind(heard, async (context, machine) => ({
                said: (await machine.run(context, 'cat', 'said')).output,
            })),
        ],
        commands: [{ call: heard.name, on: onMachine, refuses: [] }],
        grants: [runOnMachine],
        name: 'echo',
        pages: [
            {
                answers: heard.name,
                blocks: drawn,
                icon: plugIcon,
                id: 'echo',
                order: 1,
                pattern: listing,
                title: 'Echo',
            },
        ],
        space: machineSpace,
        summary: 'A part of the proofs that draws what a machine says.',
    };
}

// value: the page of the part read on `dev`, a machine whose owner wrote `words`, with the part drawing them where
// `put` says.
async function read(put: Put, words: string): Promise<readonly [number, string, string]> {
    const core = over(
        { started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, name) => {
                    if (name !== 'dev') {
                        throw noMachine.of(name);
                    }
                    await Promise.resolve();
                },
                names: async () => await Promise.resolve(['dev']),
                run: async () => await Promise.resolve({ exit: 0, output: words }),
            }),
        },
        echo(put),
    );
    const program = new Program({ calls: core.calls, name: 'spwn' });
    const [exit, answered, refused] = await program.told(background(), ['pages', 'read', 'machine/dev/echo']);
    return [exit, answered.trim(), refused];
}

describe('pages', () => {
    test('a text the owner wrote reaches the page as a text, escaped on the wire, never as markup', async () => {
        // When - a machine whose owner wrote markup is read
        const [exit, answered] = await read('text', '<script>alert(1)</script>&');

        // Then - the page answers the text, its markup escaped
        expect(exit).toBe(0);
        expect(answered).toContain(String.raw`<script>alert(1)</script>&`);
        expect(answered).not.toContain('<script>');
    });

    test('a place of the tree a page opens is accepted, and a free text in its place never is', async () => {
        // Given - the places a hostile text could name: a script, a file, a path of this Mac, a way out of the tree
        const hostile = [
            'javascript:alert(1)',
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
            '',
        ];

        // When - each is drawn as the page an entry opens, and as the page a button opens
        const told = await Promise.all(
            hostile.flatMap((words) => [read('opens', words), read('page', words)]),
        );

        // Then - every one is refused before it reaches a face, and a sound place is drawn
        expect(told.map(([exit]) => exit).filter((exit) => exit === 0)).toEqual([]);
        expect(told.every(([, , refused]) => refused !== '')).toBe(true);
        expect((await read('opens', 'machine/dev'))[0]).toBe(0);
        expect((await read('page', 'os/look/tokens'))[0]).toBe(0);
        expect((await read('opens', 'machine/This Mac'))[0]).toBe(0);
    });

    test('a free text never becomes the call a button asks', async () => {
        // When - what a machine said is drawn as the call of a button
        const [exit, , refused] = await read('call', 'vault.remove');

        // Then - the page is refused: the call is none of the acts it declares
        expect(exit).not.toBe(0);
        expect(refused).toContain('vault.remove');
    });
});
