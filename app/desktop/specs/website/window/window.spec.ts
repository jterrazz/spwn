import { button, content, heading, table, within } from '@jterrazz/test';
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

        // Then - it says what the reference says, and nothing went wrong
        expect(result.content.text).toContain('2 Macs · 3 machines · 1 thing needs you');
        expect(result.content.text).toContain('GitHub sign-in expired on linux-dev');
        expect(result.content.text).toContain('412');
        expect(result.content.text).toContain('Linux workspace · on Mac mini');
        expect(result.errors.text).toBe('');
    });

    test('a declared button is handed back and does nothing else', async () => {
        // Given - the Overview of Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the leading button of its head is pressed, then the button of its need
            await visitor.click(button('New machine'));
            await visitor.see(content('machines.new', { exact: false }));
            await visitor.click(button('Open Accounts'));
            await visitor.see(content('open:machine/accounts', { exact: false }));
        });

        // Then - the demo world acknowledged the last intent, and the page did not move
        expect(result.content.text).toContain(
            'Acknowledged by the demo world, and wired to nothing yet: open:machine/accounts',
        );
        expect(result.content.text).toContain('2 Macs · 3 machines · 1 thing needs you');
        expect(result.errors.text).toBe('');
    });

    test('a row of the fleet opens the page of its machine', async () => {
        // Given - the Overview of Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the row of a machine is pressed
            await visitor.click(within(table('Fleet'), content('linux-dev')));
            await visitor.see(heading('linux-dev'));
        });

        // Then - its page is open, and says it is not built yet
        expect(result.content.text).toContain('linux-dev is not built yet');
        expect(result.errors.text).toBe('');
    });

    test('the switch opens Agent on its Overview, its worlds said as sandboxes', async () => {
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

    test('a key opens OS on its Overview, each workflow with the button of its row', async () => {
        // Given - the desktop on Machine
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the third space is asked for by its key, and the button of a row is pressed
            await visitor.press('Meta+3');
            await visitor.see(within(table('Workflows'), content('weekly retro')));
            await visitor.click(within(table('Workflows'), button('Stop')));
            await visitor.see(content('workflows.stop:docs gate', { exact: false }));
        });

        // Then - the page that opens OS is drawn, and the press was handed back
        expect(result.content.text).toContain(
            '2 projects · 3 workflows · the Library holds 4 files',
        );
        expect(result.content.text).toContain('workflows.stop:docs gate');
        expect(result.errors.text).toBe('');
    });

    test('the bar collapses to its rail and comes back, the page staying open', async () => {
        // Given - the Overview of Machine, its bar wide
        const result = await website.visit(OPENING, async (visitor) => {
            // When - the handle of its edge is pressed, then pressed again
            await visitor.click(button('Collapse or expand the navigation'));
            await visitor.gone(content('Engine running'));
            await visitor.click(button('Collapse or expand the navigation'));
            await visitor.see(content('Engine running'));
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
        expect(result.content.text).not.toContain('Engine running');
        expect(result.content.text).toContain('Fleet');
        expect(result.errors.text).toBe('');
    });

    test('the page that measures draws four figures, every machine, and the busiest processes', async () => {
        // Given - the desktop opened from the tree on the page that measures
        const result = await website.visit(OPENING, async (visitor) => {
            // When - its entry is pressed, then another span is picked
            await visitor.click(button('Activity'));
            await visitor.see(within(table('Busiest'), content('Xcode')));
            await visitor.click(button('1 h'));
            await visitor.see(content('span:1 h', { exact: false }));
        });

        // Then - it says what the reference says, with its scope, and the pick was handed back
        expect(result.content.text).toContain('This Mac and 2 running machines · last 6 min');
        expect(result.content.text).toContain('All machines');
        expect(result.content.text).toContain('MB/s written');
        expect(result.content.text).toContain('span:1 h');
        expect(result.errors.text).toBe('');
    });

    test('a page not read yet holds its shapes and says no word of a page', async () => {
        // Given - the page that measures, in a world that has not read it
        const result = await website.visit(`${MEASURED}&variant=loading`);

        // Then - neither its head nor a figure is said
        expect(result.content.text).not.toContain('last 6 min');
        expect(result.content.text).not.toContain('Busiest');
        expect(result.errors.text).toBe('');
    });

    test('a page with nothing yet keeps its head and says so, with the button that explains', async () => {
        // Given - the page that measures, in a world that holds nothing for it
        const result = await website.visit(`${MEASURED}&variant=empty`, async (visitor) => {
            // When - the button under the sentence is pressed
            await visitor.click(button('Read how it fills'));
            await visitor.see(content('guide.read', { exact: false }));
        });

        // Then - the head stands, and the body is one sentence
        expect(result.content.text).toContain('This Mac and 2 running machines · last 6 min');
        expect(result.content.text).toContain('Nothing in Activity yet');
        expect(result.content.text).not.toContain('Busiest');
        expect(result.errors.text).toBe('');
    });

    test('a page the engine did not answer says so above, then that there is nothing to show', async () => {
        // Given - the page that measures, in a world whose engine did not answer
        const result = await website.visit(`${MEASURED}&variant=failed`, async (visitor) => {
            // When - the two buttons it offers are seen
            await visitor.see(button('Try again'));
            await visitor.see(button('Start the engine'));
        });

        // Then - both sentences are said, and no figure is
        expect(result.content.text).toContain('The engine did not answer');
        expect(result.content.text).toContain('Nothing to show');
        expect(result.content.text).not.toContain('Busiest');
        expect(result.errors.text).toBe('');
    });
});
