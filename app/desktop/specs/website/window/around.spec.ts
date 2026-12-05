import { button, content, dialog, focused, heading, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';

// value: the Guide of a home with no marker, drawn from the engine of this tree on its name step, the one before its
// value: setup step, and the sheet the setup's button asks the owner's yes in.
const UNMARKED = '/proof.html?source=engine&unmarked&page=around/guide/name';
const OWNING = dialog('Run machines in this account?');

describe('around', () => {
    test("the setup step's yes is asked over the Guide and holds the keyboard: Escape leaves it, and its button is pressed", async () => {
        // Given - the setup step of the Guide in a home with no marker
        const result = await website.visit(UNMARKED, async (visitor) => {
            // When - the name is skipped, Set up this Mac pressed, its sheet left by Escape, then by Cancel, then answered yes
            await visitor.see(content('Step 5 of 7'));
            await visitor.click(button('Skip'));
            await visitor.see(heading('Machines on This Mac'));
            await visitor.click(button('Set up this Mac'));
            await visitor.see(focused(OWNING));
            await visitor.press('Escape');
            await visitor.gone(OWNING);
            await visitor.click(button('Set up this Mac'));
            await visitor.click(within(OWNING, button('Cancel')));
            await visitor.gone(OWNING);
            await visitor.click(button('Set up this Mac'));
            await visitor.click(within(OWNING, button('Set up this Mac')));
            await visitor.gone(OWNING);
            await visitor.see(content('Set up: Spwn runs machines of its own in this account.'));
        });

        // Then - the Guide is still drawn, and the engine said what it made in the window's words
        expect(result.content.text).toContain('Machines on This Mac');
        expect(result.content.text).not.toContain('Done on This Mac');
        expect(result.errors.text).toBe('');
    });

    test('the Guide is walked over the page it was opened from, and a step that asks calls for its permission', async () => {
        // Given - Permissions, and the Guide opened from it
        const result = await website.visit('/proof.html?page=around/settings', async (visitor) => {
            // When - its first step is passed, and the second asks
            await visitor.click(button('Open the Guide'));
            await visitor.see(content('Step 1 of 6 · optional'));
            await visitor.click(button('Next'));
            await visitor.see(content('Step 2 of 6 · optional'));
            await visitor.click(button('Ask'));
            await visitor.see(content('macOS asks you now', { exact: false }));
        });

        // Then - the step says its state and what is said of the whole walk, over Permissions still drawn
        expect(result.content.text).toContain(
            'A macOS permission. Its prompt shows only after you press Ask.',
        );
        expect(result.content.text).toContain('Not asked');
        expect(result.content.text).toContain(
            'Nothing here is forced: skip any step and Spwn still runs.',
        );
        expect(result.content.text).toContain('What macOS lets Spwn do');
        expect(result.errors.text).toBe('');
    });

    test('the last step of the Guide opens Spwn on Machine, and the Guide is gone', async () => {
        // Given - the last step of the Guide, opened by a launch
        const result = await website.visit(
            '/proof.html?page=around/guide/ready',
            async (visitor) => {
                // When - Spwn is opened
                await visitor.see(content('Step 6 of 6'));
                await visitor.click(button('Open Spwn'));
                await visitor.gone(content('Step 6 of 6'));
            },
        );

        // Then - the Overview of Machine is the open page, and no step is said
        expect(result.content.text).toContain('2 Macs · 3 machines · 1 thing needs you');
        expect(result.content.text).not.toContain('Open Permissions');
        expect(result.errors.text).toBe('');
    });

    test('the Guide checks this Mac before it is named, and says what the shell read of it', async () => {
        // Given - the step of the Guide that checks this Mac, in a proof whose shell read Apple silicon and 182 GB free
        const result = await website.visit(
            '/proof.html?page=around/guide/this-mac',
            async (visitor) => {
                // When - the step is drawn
                await visitor.see(content('Step 4 of 6 · needed to run machines'));
            },
        );

        // Then - it asks for Apple silicon and room on the disk, and says what was found
        expect(result.content.text).toContain(
            'Spwn runs its machines on Apple silicon, on the disk of this Mac.',
        );
        expect(result.content.text).toContain('Apple silicon · 182 GB free');
        expect(result.errors.text).toBe('');
    });

    test('settings shows the hypervisor under its own tab, and lists the next as not to be chosen', async () => {
        // Given - Settings, on its first tab
        const result = await website.visit('/proof.html?page=around/settings', async (visitor) => {
            // When - the tab Hypervisor is pressed
            await visitor.click(content('Hypervisor', { exact: true }));
            await visitor.see(content('What Tart rests on'));
        });

        // Then - Tart is in use, its parts are named, and KVM comes after the beta
        expect(result.content.text).toContain('In use · trust not read');
        expect(result.content.text).toContain('/usr/bin/curl');
        expect(result.content.text).toContain('After the beta');
        expect(result.errors.text).toBe('');
    });

    test('the inbox drops what needs you then what can wait, and a row opens the page that answers it', async () => {
        // Given - the Overview of Machine, its inbox marked
        const dropped = await website.visit(
            '/proof.html?page=machine/overview',
            async (visitor) => {
                // When - the inbox is dropped
                await visitor.click(button('Inbox, 2 need you'));
                await visitor.see(content('38 GB can be freed on This Mac'));
            },
        );
        const answered = await website.visit(
            '/proof.html?page=machine/overview',
            async (visitor) => {
                // When - the row of the missing permission is pressed
                await visitor.click(button('Inbox, 2 need you'));
                await visitor.click(button('Local Network is missing'));
                await visitor.see(content('What macOS lets Spwn do', { exact: false }));
            },
        );

        // Then - the inbox said its four rows over the Overview, and the row opened Permissions and left the inbox
        expect(dropped.content.text).toContain('linux-dev drifted from its file');
        expect(dropped.content.text).toContain('Fleet');
        expect(answered.content.text).not.toContain('38 GB can be freed on This Mac');
        expect(`${dropped.errors.text}${answered.errors.text}`).toBe('');
    });
});
