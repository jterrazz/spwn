import {
    button,
    content,
    dialog,
    disabled,
    field,
    heading,
    navigation,
    table,
    within,
} from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';

const OPENING = '/proof.html?page=machine/overview';
const MEASURED = '/proof.html?page=machine/activity';

describe('window', () => {
    test('opens Machine on its Overview: the sentence, the two buttons, the need, four figures and the fleet', async () => {
        // Given - the desktop opened on the page that opens Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - its head and its fleet are drawn
            await visitor.see(heading('Overview'));
            await visitor.see(button('New machine'));
            await visitor.see(within(table('Fleet'), content('linux-dev')));
        });

        // Then - it says what the reference says, says it is the demo, and nothing went wrong
        expect(result.content.text).toContain('2 Macs · 3 machines · 1 thing needs you');
        expect(result.content.text).toContain('GitHub sign-in expired on linux-dev');
        expect(result.content.text).toContain('Linux workspace · on Mac mini');
        expect(result.content.text).toContain('Demo');
        expect(result.errors.text).toBe('');
    });

    test('a button that calls is busy until the engine answers, then says what its call became', async () => {
        // Given - the Overview of Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the leading button of its head is pressed
            await visitor.click(button('New machine'));
            await visitor.see(disabled(button('New machine')));
            await visitor.see(content('machines.create', { exact: false }));
        });

        // Then - the call was acknowledged by its name, and the page did not move
        expect(result.content.text).toContain(
            'Acknowledged by the demo, and wired to nothing: machines.create',
        );
        expect(result.content.text).toContain('2 Macs · 3 machines · 1 thing needs you');
        expect(result.errors.text).toBe('');
    });

    test('the switch of an extension on a machine turns it the other way there, by its command', async () => {
        // Given - the page of a machine, Ports on there
        const result = await website.visit(
            '/proof.html?page=machine/at:linux-dev',
            async (visitor) => {
                // When - the switch of Ports is pressed
                await visitor.click(field('Ports'));
                await visitor.see(content('extensions.off on ports', { exact: false }));
            },
        );

        // Then - the call turns Ports off on that machine, and nothing went wrong
        expect(result.content.text).toContain(
            'Acknowledged by the demo, and wired to nothing: extensions.off on ports',
        );
        expect(result.errors.text).toBe('');
    });

    test('a control whose call waits for what is not built is drawn, and takes no press', async () => {
        // Given - controls whose sheets or commands are not built: Storage, Ports, Sandboxes
        const waiting = [
            ['machine/storage', button('Move a folder')],
            ['machine/ports', button('Share a port')],
            ['agent/sandboxes', button('New sandbox')],
            ['agent/sandboxes', button('Logs')],
        ] as const;
        const errors: string[] = [];
        for (const [page, control] of waiting) {
            const result = await website.visit(`/proof.html?page=${page}`, async (visitor) => {
                // When - the control is looked for
                await visitor.see(disabled(control));
            });
            errors.push(result.errors.text);
        }

        // Then - each is drawn closed to a press, and nothing went wrong
        expect(errors).toStrictEqual(waiting.map(() => ''));
    });

    test('a call the engine refuses says the sentence of its refusal', async () => {
        // Given - the Overview of Machine, in an engine that refuses every call
        const result = await website.visit(`${OPENING}&variant=refusing`, async (visitor) => {
            // When - the leading button of its head is pressed
            await visitor.click(button('New machine'));
            await visitor.see(content('refuses every call', { exact: false }));
        });

        // Then - the refusal names the call, and the page is still drawn
        expect(result.content.text).toContain(
            'The demo refuses every call in this variant: machines.create',
        );
        expect(result.content.text).toContain('Fleet');
        expect(result.errors.text).toBe('');
    });

    test('a secret is added under the name typed in the sheet its button opens', async () => {
        // Given - the page of Accounts
        const result = await website.visit('/proof.html?page=machine/accounts', async (visitor) => {
            // When - Add a secret is pressed, a name is typed in its sheet, and the sheet is answered
            await visitor.click(button('Add a secret'));
            await visitor.fill(within(dialog('Add a secret?'), field('The name')), 'deploy-token');
            await visitor.click(within(dialog('Add a secret?'), button('Add a secret')));
            await visitor.see(content('vault.add', { exact: false }));
        });

        // Then - the call was made, and nothing went wrong
        expect(result.content.text).toContain(
            'Acknowledged by the demo, and wired to nothing: vault.add',
        );
        expect(result.errors.text).toBe('');
    });

    test('the button of a need opens the page it names, and makes no call', async () => {
        // Given - the Overview of Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the button of its need is pressed
            await visitor.click(button('Open Accounts'));
            await visitor.see(heading('Accounts'));
        });

        // Then - the page of the sign-ins is open, and nothing was acknowledged
        expect(result.content.text).toContain('linux-dev is signed out of GitHub');
        expect(result.content.text).not.toContain('Acknowledged');
        expect(result.errors.text).toBe('');
    });

    test('every row of the three trees opens its page, and one not built says so under its name', async () => {
        // Given - the desktop on Machine, and the rows of each space with what its page says first
        const trees: readonly (readonly [key: string, drawn: string[], unbuilt: string[]])[] = [
            [
                'Meta+1',
                [
                    'Overview',
                    'Library',
                    'Activity',
                    'Accounts',
                    'Awake',
                    'Automations',
                    'Ports',
                    'Storage',
                    'Servers',
                ],
                [],
            ],
            ['Meta+2', ['Overview', 'Library', 'Sandboxes'], ['Agents', 'Teams', 'Bridge']],
            [
                'Meta+3',
                ['Overview', 'Library', 'Specs', 'Design'],
                ['Studios', 'Projects', 'Workflows', 'Wiki'],
            ],
        ];
        const result = await website.visit(OPENING, async (visitor) => {
            // When - each row of each tree is pressed in turn
            for (const [key, drawn, unbuilt] of trees) {
                await visitor.press(key);
                for (const label of [...drawn, ...unbuilt]) {
                    await visitor.click(
                        within(navigation('Navigation'), button(label, { exact: false })),
                    );
                    await visitor.see(
                        unbuilt.includes(label)
                            ? content(`${label} is not built yet`)
                            : heading(label),
                    );
                }
            }
        });

        // Then - the last row pressed is the page drawn, and nothing went wrong on the way
        expect(result.content.text).toContain('Wiki is not built yet');
        expect(result.errors.text).toBe('');
    });

    test('the Servers page lists the machines Spwn keeps, each with its health, its uptime and a Disable that asks', async () => {
        // Given - the desktop on Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the row of Servers is pressed
            await visitor.click(
                within(navigation('Navigation'), button('Servers', { exact: false })),
            );
            await visitor.see(heading('Servers'));
        });

        // Then - each server says its health, its check and its uptime, and each can be disabled
        expect(result.content.text).toContain('2 servers kept');
        expect(result.content.text).toContain('99.93 % over 30 days, 1 down');
        expect(result.content.text).toContain('Check silent');
        expect(result.content.text).toContain('Disable');
        expect(result.errors.text).toBe('');
    });

    test('the field of Find lists the pages and machines named like what is typed, and Enter opens the first', async () => {
        // Given - the Overview of Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - Find is opened by ⌘K, a name nothing has is typed, then a machine's
            await visitor.press('Meta+k');
            await visitor.fill(field('Find'), 'nothing like it');
            await visitor.see(content('Nothing is named like that.'));
            await visitor.fill(field('Find'), 'linux');
            await visitor.see(within(dialog('Pages found'), button('linux-dev', { exact: false })));
            await visitor.gone(within(dialog('Pages found'), button('Overview', { exact: false })));
            await visitor.press('Enter');
            await visitor.gone(dialog('Pages found'));
            await visitor.see(heading('linux-dev', { exact: false }));
            await visitor.gone(heading('Overview'));

            // When - Find is opened by its button and a page of another space is pressed
            await visitor.click(button('Find', { exact: false }));
            await visitor.fill(field('Find'), 'work');
            await visitor.click(
                within(dialog('Pages found'), button('Workflows', { exact: false })),
            );
            await visitor.see(content('Workflows is not built yet'));
        });

        // Then - Find has left, on the page it opened last, and nothing went wrong on the way
        expect(result.content.text).toContain('Workflows is not built yet');
        expect(result.content.text).not.toContain('Nothing is named like that.');
        expect(result.errors.text).toBe('');
    });

    test('a row of the fleet opens the page of its machine', async () => {
        // Given - the Overview of Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the row of a machine is pressed
            await visitor.click(within(table('Fleet'), content('linux-dev')));
            await visitor.see(content('Extensions'));
        });

        // Then - its page is open under its own tree, and says what it needs
        expect(result.content.text).toContain('All machines');
        expect(result.content.text).toContain('1 sign-in expired');
        expect(result.errors.text).toBe('');
    });

    test('the switch opens Agent on its Overview, with its sandboxes', async () => {
        // Given - the desktop on Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - Agent is pressed in the switch
            await visitor.click(button('Agent'));
            await visitor.see(button('New agent'));
        });

        // Then - the page that opens Agent is drawn
        expect(result.content.text).toContain('6 agents · 3 teams · 2 sandboxes running');
        expect(result.content.text).toContain('wiki-owner waits for you');
        expect(result.content.text).toContain('machine-guard');
        expect(result.errors.text).toBe('');
    });

    test('a key opens OS on its Overview, and the Stop of a row asks a yes, then calls on its workflow', async () => {
        // Given - the desktop on Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the third space is asked for by its key, the Stop of a row is pressed, and its yes given
            await visitor.press('Meta+3');
            await visitor.see(within(table('Workflows'), content('weekly retro')));
            await visitor.click(within(table('Workflows'), button('Stop')));
            await visitor.see(content('Stop this workflow?'));
            await visitor.click(within(dialog('Stop this workflow?'), button('Stop')));
            await visitor.see(content('on docs gate', { exact: false }));
        });

        // Then - the page that opens OS is drawn, and the call was made on the workflow of its row
        expect(result.content.text).toContain(
            '2 projects · 3 workflows · the Library holds 4 files',
        );
        expect(result.content.text).toContain('12 min ago');
        expect(result.content.text).toContain('workflows.stop on docs gate');
        expect(result.errors.text).toBe('');
    });

    test('the bar collapses to its rail and comes back, the page staying open', async () => {
        // Given - the Overview of Machine, its bar wide
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the handle of its edge is pressed, then pressed again
            await visitor.click(button('Collapse or expand the navigation'));
            await visitor.gone(content('Demo'));
            await visitor.click(button('Collapse or expand the navigation'));
            await visitor.see(content('Demo'));
        });

        // Then - the tree is back, and the page is the one that was open
        expect(result.content.text).toContain('Automations');
        expect(result.content.text).toContain('2 Macs · 3 machines · 1 thing needs you');
        expect(result.errors.text).toBe('');
    });

    test('a launch that asks for a collapsed bar opens on the rail', async () => {
        // Given - the desktop launched collapsed
        const result = await website.visit(`${OPENING}&collapsed`, async (visitor) => {
            // When - its page is drawn
            await visitor.see(button('New machine'));
        });

        // Then - the tree says no label, and the page is whole
        expect(result.content.text).not.toContain('Demo');
        expect(result.content.text).toContain('Fleet');
        expect(result.errors.text).toBe('');
    });

    test('the page that measures reads again under the span that is picked', async () => {
        // Given - the desktop opened from the tree on the page that measures
        const result = await website.visit(OPENING, async (visitor) => {
            // When - its entry is pressed, then another span is picked
            await visitor.click(button('Activity'));
            await visitor.see(within(table('Busiest'), content('Xcode')));
            await visitor.click(button('1 h'));
            await visitor.see(content('last 1 h', { exact: false }));
        });

        // Then - the page says the span it was read under, with its scope and its figures
        expect(result.content.text).toContain('This Mac and 2 running machines · last 1 h');
        expect(result.content.text).not.toContain('last 6 min');
        expect(result.content.text).toContain('All machines');
        expect(result.content.text).toContain('MB/s written');
        expect(result.errors.text).toBe('');
    });

    test('a page not read yet holds its shapes and says no word of a page', async () => {
        // Given - the page that measures, in an engine that has not read it
        const result = await website.visit(`${MEASURED}&variant=loading`);

        // Then - neither its head nor a figure is said
        expect(result.content.text).not.toContain('last 6 min');
        expect(result.content.text).not.toContain('Busiest');
        expect(result.errors.text).toBe('');
    });

    test('a page with nothing yet keeps its head and says so, and its button opens what explains', async () => {
        // Given - the page that measures, in an engine that holds nothing for it
        const result = await website.visit(`${MEASURED}&variant=empty`, async (visitor) => {
            // When - its sentence is seen, then the button under it is pressed
            await visitor.see(content('Nothing in Activity yet'));
            await visitor.see(content('last 6 min', { exact: false }));
            await visitor.click(button('Read how it fills'));
            await visitor.see(content('Step 1 of 5 · optional'));
        });

        // Then - the Guide is open on its first step, over the page that holds nothing
        expect(result.content.text).toContain('Open at login');
        expect(result.content.text).toContain('Nothing in Activity yet');
        expect(result.errors.text).toBe('');
    });

    test('a page the engine did not answer says so above, then that there is nothing to show', async () => {
        // Given - the page that measures, where the engine did not answer
        const result = await website.visit(`${MEASURED}&variant=failed`, async (visitor) => {
            // When - the two buttons it offers are seen, and the first is pressed
            await visitor.see(button('Start the engine'));
            await visitor.click(button('Try again'));
            await visitor.see(button('Try again'));
        });

        // Then - both sentences are said again, and no figure is
        expect(result.content.text).toContain('The engine did not answer');
        expect(result.content.text).toContain('Nothing to show');
        expect(result.content.text).not.toContain('Busiest');
        expect(result.errors.text).toBe('');
    });
});
