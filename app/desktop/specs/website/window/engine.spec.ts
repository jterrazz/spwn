import { button, content, dialog, disabled, field, heading, table, within } from '@jterrazz/test';
import { api } from '@spwn/extension';
import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';

// value: the desktop as a build of development draws it with `--source engine`: the adapter of the engine of this
// value: tree, over the socket its recording plays, the one `app/specs` writes from what the program answers.
const ENGINE = '/proof.html?source=engine&page=machine/activity';

// value: the sheet of a machine's Delete, which asks its name typed again, and its Delete closed to a press.
const DELETING = dialog('Delete this machine?');
const CLOSED = disabled(button('Delete'));

// value: Activity drawn over a source, once its rows by machine are.
async function activity(source: string): ReturnType<typeof website.visit> {
    return await website.visit(
        `/proof.html?source=${source}&page=machine/activity`,
        async (visitor) => {
            await visitor.see(within(table('By machine'), content('lab')));
        },
    );
}

describe('engine', () => {
    test('draws Activity as the engine answered it: a row per machine, the stopped one not read, and no demo', async () => {
        // Given - the desktop on the engine of this tree, opened on Activity
        const result = await website.visit(ENGINE, async (visitor) => {
            // When - its rows by machine are drawn
            await visitor.see(heading('Activity'));
            await visitor.see(within(table('By machine'), content('lab')));
        });

        // Then - the page says what the engine said and whose figures they are, and draws nothing of the demo
        expect(result.content.text).toContain('All machines · the figures of dev · last 6 min');
        expect(result.content.text).toContain('Linux workspace · on This Mac');
        expect(result.content.text).toMatch(/never sampled[\s\S]*Not read/v);
        expect(result.content.text).not.toMatch(/Demo|linux-dev/v);
        expect(result.errors.text).toBe('');
    });

    test('draws the same page from the recording as from the engine that answers it', async () => {
        // Given - the recording drawn as it is, and the engine on a socket that answers the recording
        // When - the page of each and its rows by machine are drawn
        const recording = await activity('recording');
        const engine = await activity('engine');

        // Then - the two are the same document, word for word, with nothing refused on either
        expect(engine.content.text).toBe(recording.content.text);
        expect(recording.content.text).toContain('All machines · the figures of dev · last 6 min');
        expect(recording.errors.text + engine.errors.text).toBe('');
    });

    test.each([
        [
            'the Overview of every machine, with their needs',
            'machine/overview',
            'All machines · 5 things need you',
        ],
        ['the Storage of a machine', 'machine/dev/storage', 'dev · 9.3 GB used of 10 GB'],
        [
            'the Sign-ins of a machine, the Accounts of the demo',
            'machine/dev/sign-ins',
            'Who is signed in on each machine',
        ],
    ])(
        'draws %s from the engine as the recording holds it, and nothing of the demo',
        async (_name, page, says) => {
            // Given - the recording drawn as it is, and the engine on a socket that answers the recording
            const drawn = async (source: string): ReturnType<typeof website.visit> =>
                await website.visit(
                    `/proof.html?source=${source}&page=${page}`,
                    async (visitor) => {
                        // When - the page and its sentence are drawn
                        await visitor.see(content(says));
                    },
                );
            const recording = await drawn('recording');
            const engine = await drawn('engine');

            // Then - the two are the same document, word for word, with nothing refused and nothing of the demo
            expect(engine.content.text).toBe(recording.content.text);
            expect(engine.content.text).not.toMatch(/Demo|linux-dev/v);
            expect(recording.errors.text + engine.errors.text).toBe('');
        },
    );

    test('a move asks the plugin typed in its sheet, a bare yes never acts, and the engine refuses it in its own words', async () => {
        // Given - the Storage of a machine, drawn from the engine
        const result = await website.visit(
            '/proof.html?source=engine&page=machine/dev/storage',
            async (visitor) => {
                // When - Move is pressed, its sheet waits for the name, then the plugin is typed and the sheet answered
                await visitor.click(button('Move a folder'));
                const sheet = dialog('Move the folder this plugin left?');
                const move = within(sheet, button('Move a folder'));
                await visitor.see(disabled(move));
                await visitor.fill(within(sheet, field('The plugin')), 'npm');
                await visitor.click(move);
                await visitor.see(content('nothing acts on it before the swap', { exact: false }));
            },
        );

        // Then - the window says the engine's refusal, as the engine wrote it, and nothing was judged by the window
        expect(result.content.text).toContain(
            'the machine is still run by the released Spwn, so nothing acts on it before the swap',
        );
        expect(result.content.text).toContain('dev · 9.3 GB used of 10 GB');
        expect(result.errors.text).toBe('');
    });

    test('a share asks the port typed in its sheet, names the private network, and says the engine refusing it on a machine the released Spwn runs', async () => {
        // Given - the Ports of a machine, drawn from the engine
        const result = await website.visit(
            '/proof.html?source=engine&page=machine/dev/ports',
            async (visitor) => {
                // When - Share a port is pressed, the port is typed in its sheet and the sheet answered
                await visitor.click(button('Share a port'));
                const sheet = dialog('Share this port?');
                const said = content('the private network when none is', { exact: false });
                await visitor.see(within(sheet, said));
                await visitor.fill(within(sheet, field('The port')), '3000');
                await visitor.click(within(sheet, button('Share a port')));
                await visitor.see(content('still run by the released Spwn', { exact: false }));
            },
        );

        // Then - the engine's answer is said, and the page names no audience wider than the private network
        expect(result.content.text).toContain(
            'the machine is still run by the released Spwn, so nothing acts on it before the swap',
        );
        expect(result.content.text).not.toContain('Public');
        expect(result.errors.text).toBe('');
    });

    test('free asks a yes, and the engine refuses it on the machine the released Spwn runs', async () => {
        // Given - the Storage of a machine, drawn from the engine
        const result = await website.visit(
            '/proof.html?source=engine&page=machine/dev/storage',
            async (visitor) => {
                // When - Free is pressed, and its sheet is answered yes
                await visitor.click(button('Free 0 GB'));
                await visitor.click(within(dialog('Free this space?'), button('Free 0 GB')));
                await visitor.see(content('nothing acts on it before the swap', { exact: false }));
            },
        );

        // Then - the engine's refusal is said
        expect(result.content.text).toContain(
            'the machine is still run by the released Spwn, so nothing acts on it before the swap',
        );
        expect(result.errors.text).toBe('');
    });

    test('a machine the released Spwn runs is stopped only through its sheet, which names it, and the engine refuses it in its own sentence', async () => {
        // Given - the place of the running machine, drawn from the engine of this tree
        const result = await website.visit(
            '/proof.html?source=engine&page=machine/dev',
            async (visitor) => {
                // When - Stop is pressed, its sheet names the machine, and it is answered yes
                await visitor.see(content('dev · running'));
                await visitor.click(button('Stop'));
                await visitor.see(
                    within(dialog('Stop this machine?'), content('On dev.', { exact: false })),
                );
                await visitor.click(within(dialog('Stop this machine?'), button('Stop')));
                await visitor.see(content('this machine is still run by the released Spwn: dev'));
            },
        );

        // Then - the engine said why it did not stop it, and the window said nothing of its own
        expect(result.content.text).not.toMatch(/Demo|linux-dev|only reads the engine/v);
        expect(result.errors.text).toBe('');
    });

    test('a machine is deleted only by its name typed again: a yes alone deletes nothing, another name is refused, and the engine judges the name', async () => {
        // Given - the place of the stopped machine, drawn from the engine of this tree
        const result = await website.visit(
            '/proof.html?source=engine&page=machine/lab',
            async (visitor) => {
                // When - Delete is pressed: its sheet asks the name, and gives no yes until one is typed
                await visitor.see(content('lab · stopped'));
                await visitor.see(button('Start'));
                await visitor.click(button('Delete'));
                await visitor.see(within(DELETING, content('On lab.', { exact: false })));
                await visitor.see(within(DELETING, CLOSED));
                // When - another machine's name is typed, then, on a new sheet, its own
                await visitor.fill(within(DELETING, field('The name, typed to confirm')), 'dev');
                await visitor.click(within(DELETING, button('Delete')));
                await visitor.see(
                    content(
                        'the name typed after --confirm is not the one the command acts on, so nothing ran: dev',
                    ),
                );
                await visitor.click(button('Delete'));
                await visitor.fill(within(DELETING, field('The name, typed to confirm')), 'lab');
                await visitor.click(within(DELETING, button('Delete')));
                await visitor.see(content('this machine is still run by the released Spwn: lab'));
            },
        );

        // Then - the engine refused both, the wrong name before anything else, and nothing was deleted
        expect(result.content.text).toContain('lab · stopped');
        expect(result.errors.text).toBe('');
    });

    test('the Machinefile of a machine is the plan the engine answers, and a machine that follows none says why, with no Apply', async () => {
        // Given - the Machinefile of the running machine, drawn from the engine of this tree
        const result = await website.visit(
            '/proof.html?source=engine&page=machine/dev/machinefile',
            async (visitor) => {
                // When - the page is read
                await visitor.see(content('Machinefile could not be read'));
            },
        );

        // Then - the page says the engine's sentence, and offers nothing to apply
        expect(result.content.text).toContain('no file was named, and the machine follows none');
        expect(result.content.text).not.toContain('Apply');
        expect(result.errors.text).toBe('');
    });

    // value: each list of the Agent and OS spaces, the sentence the engine says of it and a word of one of its rows.
    test.each([
        ['agent/agents', '2 agents · of the project site', 'Reads what neo writes.'],
        ['agent/teams', '1 team · of the project site', 'neo, trinity'],
        ['agent/sandboxes', '1 sandbox on This Mac · of the project site', 'neo leads · trinity'],
        ['os/projects', '1 project in the folder Spwn runs in', 'Not applied'],
        ['os/workflows', '1 workflow · of the project site', 'on the clock 0 6 * * *'],
    ])(
        'draws the list %s from the engine as the recording holds it, word for word',
        async (page, says, row) => {
            // Given - the list drawn from the recording as it is, and from the engine on a socket that answers it
            const drawn = async (source: string): ReturnType<typeof website.visit> =>
                await website.visit(
                    `/proof.html?source=${source}&page=${page}`,
                    async (visitor) => {
                        // When - its rows are drawn
                        await visitor.see(content(row));
                    },
                );
            const recording = await drawn('recording');
            const engine = await drawn('engine');

            // Then - the two are the same document, in the engine's words, with nothing of the demo and nothing refused
            expect(engine.content.text).toBe(recording.content.text);
            expect(engine.content.text).toContain(says);
            expect(engine.content.text).not.toMatch(/Demo|is not built yet/v);
            expect(recording.errors.text + engine.errors.text).toBe('');
        },
    );

    test('draws the Work of OS as the engine lists it, Workflows among it', async () => {
        // Given - the desktop on the engine of this tree, opened on Workflows
        const result = await website.visit(
            '/proof.html?source=engine&page=os/workflows',
            async (visitor) => {
                // When - the page draws the workflow the engine listed
                await visitor.see(content('nightly'));
            },
        );

        // Then - the tree of OS lists its Work from the engine, and the page draws nothing the engine did not give
        expect(result.content.text).toMatch(/WORK\nProjects\nWorkflows\n/v);
        expect(result.content.text).not.toMatch(/Studios|Demo|is not built yet/v);
        expect(result.errors.text).toBe('');
    });

    test('an engine lost in the middle of the read of a page says the page is not read, and why', async () => {
        // Given - the engine of this tree, which closes the connection before it answers a page
        const result = await website.visit(`${ENGINE}&lost`, async (visitor) => {
            // When - the page is opened
            await visitor.see(content('Activity could not be read'));
        });

        // Then - the page is said not read, with why, and nothing of it is drawn or still read
        expect(result.content.text).toContain('Machine · not read');
        expect(result.content.text).toContain(
            'Not read: the engine ended the call before it answered',
        );
        expect(result.content.text).not.toContain('The engine said');
        expect(result.content.text).not.toMatch(/Reading Activity|By machine/v);
        expect(result.errors.text).toBe('');
    });

    test('an engine that judges the desktop of a newer extension API says so in its own words, and draws nothing of what it answers', async () => {
        // Given - an engine's verdict on a desktop one extension API newer, and a page in a shape of its own
        const older = `The engine speaks extension API ${String(api)}, older than the ${String(api + 1)} this app speaks. Nothing is read until they match: update Spwn.`;
        const result = await website.visit(`${ENGINE}&older`, async (visitor) => {
            // When - the page is opened
            await visitor.see(content(older));
        });

        // Then - the page says the engine does not match, in the engine's sentence: which side is older, what to update
        expect(result.content.text).toContain('Engine does not match');
        expect(result.content.text).toContain(older);
        expect(result.content.text).toContain('Machine · not read');
        expect(result.content.text).not.toMatch(/Reading Activity|By machine/v);
        expect(result.errors.text).toBe('');
    });
});
