import { content, heading, table, within } from '@jterrazz/test';
import { api } from '@spwn/extension';
import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';

// value: the desktop as a build of development draws it with `--source engine`: the adapter of the engine of this
// value: tree, over the socket its recording plays, the one `app/specs` writes from what the program answers.
const ENGINE = '/proof.html?source=engine&page=machine/activity';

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
