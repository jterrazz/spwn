import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { asking, flat, windowAt } from './drawn.tsx';

describe('rules', () => {
    test('says each rule, its last run, its kind and its switch, and the upkeep time', async () => {
        // Given - Rules on the demo's fleet
        const result = await component.render(windowAt('#/overview/rules'), async (visitor) => {
            await visitor.see(content('Has not run yet'));
        });

        // Then - the head, a run with its retries, a spawn blocked, a rule never run, a rule off
        const text = flat(result.content.text);
        expect(text).toContain('5 of 6 on · Nightly upkeep runs at 03:00 · Change…');
        expect(text).toMatch(
            /Last ran 03:12 on 6 machines · 1 retried[\s\S]*Last ran 09:12 on 1 spawn/u,
        );
        expect(text).toMatch(
            /never receives an account from the vault\. Has not run yet Blocks[\s\S]*freed every Sunday\. Off Takes action/u,
        );
        expect(result.html.text).toContain('aria-checked="false"');
    });

    test('the upkeep sheet of the overlays opens from Change…', async () => {
        // Given - Rules on the demo's fleet
        const seen: string[] = [];
        await component.render(
            windowAt('#/overview/rules', 'drawn', undefined, seen),
            async (visitor) => {
                // When - the owner presses Change… beside the upkeep time
                await visitor.click(button('Change…'));
            },
        );

        // Then - the upkeep sheet is opened, nothing else
        expect(seen).toStrictEqual(['upkeep']);
    });

    test('unserved: says the rules are not read, never the fixture rules', async () => {
        // Given - Rules on a source that serves none
        const result = await component.render(
            windowAt('#/overview/rules', 'unserved'),
            async (visitor) => {
                await visitor.see(
                    content('The rules are not read yet, so none can be switched here.'),
                );
            },
        );

        // Then - no rule, no switch
        expect(flat(result.content.text)).not.toMatch(/Nightly upkeep|Last ran/u);
        expect(result.html.text).not.toContain('role="switch"');
    });

    test('a switch asks its rule turned off before anything changes, and a last run opens the journal', async () => {
        // Given - the first rule's switch pressed and cancelled, then its last run
        const { ask, asked } = asking(undefined);
        const result = await component.render(
            windowAt('#/overview/rules', 'drawn', ask),
            async (visitor) => {
                await visitor.click(
                    field('A machine that differs from its Machinefile raises a need.'),
                );
                await visitor.click(button('Last ran 03:31 on 9 machines'));
            },
        );

        // Then - the act said and its command line formed by fleet, then the journal filtered to the rule
        expect(asked.map((act) => [act.title, act.command])).toStrictEqual([
            ['Turn off this rule?', { line: 'spwn rules disable 1 --yes' }],
        ]);
        expect(globalThis.location.hash).toBe('#/journal?rule=0');
        expect(result.errors.text).toBe('');
    });
});
