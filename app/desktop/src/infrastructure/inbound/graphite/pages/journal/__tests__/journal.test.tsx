import { button, component, content, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { module } from '../page.tsx';
import { flat, hosted } from './hosted.tsx';

describe('journal', () => {
    test('says the last action, then the lines in their three groups with the machine a link', async () => {
        // Given - the Journal of the demo
        const result = await component.render(hosted(module, '#/journal'), async (visitor) => {
            await visitor.see(focused(heading('Journal')));
        });

        // Then - the head says how long ago, the groups come in order, a line says who did what and how long
        const text = flat(result.content.text);
        expect(text).toContain('Last action 6 min ago');
        expect(text).toMatch(
            /Since last night[\s\S]*Last night[\s\S]*Earlier[\s\S]*Restarted/u,
        );
        expect(text).toContain('6 min ago You Opened a terminal · development-linux 0.9 s');
        expect(result.html.text).toContain('title="09:54"');
        expect(result.errors.text).toBe('');
    });

    test('a rule in the address keeps its lines, and a machine of the line opens that machine', async () => {
        // Given - the lines of the security-updates rule alone
        const result = await component.render(
            hosted(module, '#/journal?rule=1'),
            async (visitor) => {
                await visitor.see(heading('Journal'));
                await visitor.click(button('· web-server'));
            },
        );

        // Then - the line of another rule is not there, and the click moved the window to the machine
        expect(result.content.text).not.toContain('Opened a terminal');
        expect(globalThis.location.hash).toBe('#/machine/web-server/overview');
    });

    test('the night filter is a chip that removes itself, and a retried line carries an amber dot', async () => {
        // Given - last night's lines only
        const result = await component.render(
            hosted(module, '#/journal?night=1'),
            async (visitor) => {
                await visitor.see(heading('Journal'));
                await visitor.see(button('Last night Remove this filter'));
                await visitor.click(button('Last night Remove this filter'));
            },
        );

        // Then - no line of the day showed, a retried one had its dot, and the filter left the address
        expect(result.html.text).toContain('data-tone="warn"');
        expect(globalThis.location.hash).toBe('#/journal');
    });

    test('no line matches: the sleeping ghost, one sentence, its verb and its command', async () => {
        // Given - a result no line has with a machine no line has
        const result = await component.render(
            hosted(module, '#/journal?machine=nowhere&result=retried'),
            async (visitor) => {
                await visitor.see(content('No action matches these filters.'));
                await visitor.see(content('spwn journal'));
                await visitor.click(button('Clear the filters'));
            },
        );

        // Then - clearing emptied the address
        expect(result.errors.text).toBe('');
        expect(globalThis.location.hash).toBe('#/journal');
    });

    test('on the engine source it draws its empty state and no line of the fixture', async () => {
        // Given - the unserved fleet, as the engine answers it
        const result = await component.render(
            hosted(module, '#/journal', { variant: 'unserved' }),
            async (visitor) => {
                await visitor.see(heading('Journal'));
            },
        );

        // Then - the command stands in place of lines, and the demo's lines are not there
        expect(result.content.text).toContain('spwn journal');
        expect(result.content.text).not.toContain('Opened a terminal');
        expect(result.content.text).not.toContain('Last action');
    });
});
