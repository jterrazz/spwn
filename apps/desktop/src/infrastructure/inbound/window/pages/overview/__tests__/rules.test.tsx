import { button, component, content, field, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
import { copying, fleetOf, NOW } from '../../../overlays/__tests__/world.ts';
import { Overlaid } from '../../../overlays/overlaid.tsx';
import { module } from '../page.tsx';
import { asking, flat, windowAt } from './drawn.tsx';

const choices = [
    { id: 'images', sentence: 'Free images.', caveat: 'Review image deletion.' },
    { id: 'old-benches', sentence: 'Remove benches.', caveat: 'Review bench deletion.' },
] as const;

function opened(on = false) {
    globalThis.history.replaceState(null, '', '#/overview/rules');
    const { engine, fleet } = told();
    const source = {
        ...fleetOf(),
        source: fleet.source,
        built: fleet.built,
        rules: fleet.rules,
        run: fleet.run,
    };
    const rules = [
        ...choices.map((one) => ({ ...one, kind: 'acts', on })),
        { id: 'security', kind: 'acts', sentence: 'Update nightly.', on: false },
    ];
    const show = () => {
        for (const request of engine.of('rules.list')) {
            request.tell(line({ answer: { upkeep: '03:00', rules } }));
        }
    };
    return {
        engine,
        show,
        page: <Overlaid clock={() => NOW} fleet={source} pages={[module]} tabs={[]} />,
    };
}

describe('rules', () => {
    test.each([false, true])(
        'the listed caveats describe only their own switches when on=%s',
        async (on) => {
            // Given - the engine in a different order with a third rule that takes action
            const { page, show } = opened(on);
            const descriptions: (null | string | undefined)[] = [];
            const drawn: boolean[] = [];

            // When - each switch and the description on its own row are read
            await component.render(page, async (visitor) => {
                show();
                await visitor.see(content('Update nightly.'));
                for (const control of document.querySelectorAll('.rrow [role="switch"]')) {
                    const id = control.getAttribute('aria-describedby');
                    const said = id === null ? null : document.querySelector(`[id="${id}"]`);
                    drawn.push(said !== null && !said.classList.contains('vh-only'));
                    descriptions.push(
                        id === null
                            ? null
                            : control.closest('.rrow')?.querySelector(`[id="${id}"]`)?.textContent,
                    );
                }
            });

            // Then - each sentence comes from the matching engine row, including while switched off
            expect(descriptions).toStrictEqual([choices[0].caveat, choices[1].caveat, null]);

            // Then - and it is drawn only for a rule that is on
            expect(drawn).toStrictEqual([on, on, false]);
        },
    );

    test.each(choices)(
        '$id shows its warning above the command and runs only on yes',
        async ({ id, sentence, caveat }) => {
            // Given - an automatic deletion switch in the real Rules page and confirmation sheet
            const { page, show, engine } = opened();
            const act = 'rules.enable';
            const written: string[] = [];
            const cancelled: number[] = [];
            const clipped: boolean[] = [];
            const shown: (null | string | undefined)[] = [];
            await copying(written, true, async () => {
                await component
                    .viewport({ height: 844, width: 320 })
                    .render(page, async (visitor) => {
                        show();

                        // When - the owner cancels, then returns and explicitly turns it on
                        await visitor.click(field(sentence));
                        await visitor.see(focused(button('Cancel')));
                        const sheet = document.querySelector('[role="alertdialog"]');
                        for (const part of sheet?.querySelectorAll('#sh-d, .cmdline code') ?? []) {
                            shown.push(part.textContent);
                            clipped.push(part.scrollWidth > part.clientWidth);
                        }
                        await visitor.click(button('Copy the command'));
                        await visitor.click(button('Cancel'));
                        await visitor.gone(heading('Turn on this rule?'));
                        cancelled.push(engine.of(act).length);
                        await visitor.click(field(sentence));
                        await visitor.click(button('Turn on', { exact: true }));
                        engine.of(act)[0]?.tell(line({ answer: {} }));
                    });
            });

            // Then - the command, the clipboard and the one approved wire request agree on the engine id
            expect(written).toStrictEqual([`spwn-next rules enable ${id} --yes`]);
            expect(cancelled).toStrictEqual([0]);
            expect(clipped).toStrictEqual([false, false]);
            expect(shown).toStrictEqual([
                `${sentence} ${caveat}`,
                `spwn-next rules enable ${id} --yes`,
            ]);
            expect(engine.of(act).map(({ input, word }) => [input, word])).toStrictEqual([
                [{ rule: id }, { confirmed: true }],
            ]);
        },
    );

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
            /never receives an account from the vault\. Has not run yet Blocks[\s\S]*freed every Sunday\. Takes action/u,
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
            ['Turn off this rule?', { line: 'spwn-next rules disable 1 --yes' }],
        ]);
        expect(globalThis.location.hash).toBe('#/journal?rule=0');
        expect(result.errors.text).toBe('');
    });
});
