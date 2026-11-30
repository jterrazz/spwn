import { button, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';

describe('around', () => {
    test('the Guide is walked over the page it was opened from, and a step that asks calls for its permission', async () => {
        // Given - Permissions, and the Guide opened from it
        const result = await website.visit('/proof.html?page=around/settings', async (visitor) => {
            // When - its first step is passed, and the second asks
            await visitor.click(button('Open the Guide'));
            await visitor.see(content('Step 1 of 5 · optional'));
            await visitor.click(button('Next'));
            await visitor.see(content('Step 2 of 5 · optional'));
            await visitor.click(button('Ask'));
            await visitor.see(content('permissions.ask on Notifications', { exact: false }));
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
                await visitor.see(content('Step 5 of 5'));
                await visitor.click(button('Open Spwn'));
                await visitor.gone(content('Step 5 of 5'));
            },
        );

        // Then - the Overview of Machine is the open page, and no step is said
        expect(result.content.text).toContain('2 Macs · 3 machines · 1 thing needs you');
        expect(result.content.text).not.toContain('Open Permissions');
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
