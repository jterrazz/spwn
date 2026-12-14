import { button, component, content, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { NB } from '../../../../../../application/fleet/said.ts';
import { module } from '../page.tsx';
import { hosted } from './hosted.tsx';

describe('journal', () => {
    test('says the last action, then the lines in their three groups with the machine a link', async () => {
        // Given - the Journal of the demo
        const result = await component.render(hosted(module, '#/journal'), async (visitor) => {
            await visitor.see(focused(heading('journal')));
        });

        // Then - the head says how long ago, the groups come in order, a line says who did what and how long
        const text = result.content.text.replaceAll(NB, ' ');
        expect(text).toContain('Last action 6 min ago');
        expect(text).toMatch(
            /Since last night[\s\S]*Last night[\s\S]*Earlier[\s\S]*Restarted/u,
        );
        expect(text).toContain('6 min agoYouOpened a terminal· development-linux0.9 s');
        expect(result.html.text).toContain('title="09:54"');
        expect(result.errors.text).toBe('');
    });

    test('a machine in the address keeps its lines, and a machine of the line opens that machine', async () => {
        // Given - the lines of tmp-bench4 alone
        const result = await component.render(
            hosted(module, '#/journal?machine=tmp-bench4'),
            async (visitor) => {
                await visitor.see(heading('journal'));
                await visitor.click(button('· tmp-bench4'));
            },
        );

        // Then - Opened a terminal is not there, and the click moved the window to the machine
        expect(result.content.text).not.toContain('Opened a terminal');
        expect(globalThis.location.hash).toBe('#/machine/tmp-bench4/overview');
    });

    test('the night filter is a chip that removes itself, and a retried line carries an amber dot', async () => {
        // Given - last night's lines only
        const result = await component.render(
            hosted(module, '#/journal?night=1'),
            async (visitor) => {
                await visitor.see(heading('journal'));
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
                await visitor.click(button('Clear the filters'));
            },
        );

        // Then - the command is said, and clearing emptied the address
        expect(result.html.text).toContain('spwn journal');
        expect(globalThis.location.hash).toBe('#/journal');
    });

    test('on the engine source it draws its empty state and no line of the fixture', async () => {
        // Given - the unserved fleet, as the engine answers it
        const result = await component.render(
            hosted(module, '#/journal', { variant: 'unserved' }),
            async (visitor) => {
                await visitor.see(heading('journal'));
            },
        );

        // Then - the command stands in place of lines, and the demo's lines are not there
        expect(result.content.text).toContain('spwn journal');
        expect(result.content.text).not.toContain('Opened a terminal');
        expect(result.content.text).not.toContain('Last action');
    });
});
