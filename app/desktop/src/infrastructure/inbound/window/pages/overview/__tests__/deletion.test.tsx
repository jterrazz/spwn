import { button, component, content, field, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
import { fleetOf, NOW } from '../../../overlays/__tests__/world.ts';
import { Overlaid } from '../../../overlays/overlaid.tsx';
import { module } from '../page.tsx';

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

describe('deletion', () => {
    test.each([false, true])('the listed caveats describe only their own switches when on=%s', async (on) => {
        // Given - the engine in a different order with a third rule that takes action
        const { page, show } = opened(on);
        const descriptions: (string | null | undefined)[] = [];

        // When - each switch and the visible description on its own row are read
        await component.render(page, async (visitor) => {
            show();
            await visitor.see(content('Update nightly.'));
            for (const control of document.querySelectorAll('.rrow [role="switch"]')) {
                const id = control.getAttribute('aria-describedby');
                descriptions.push(id === null ? null : control.closest('.rrow')?.querySelector(`[id="${id}"]`)?.textContent);
            }
        });

        // Then - each sentence comes from the matching engine row, including while switched off
        expect(descriptions).toStrictEqual([choices[0].caveat, choices[1].caveat, null]);
    });

    test.each(choices)('$id shows its warning above the command and runs only on yes', async ({ id, sentence, caveat }) => {
        // Given - an automatic deletion switch in the real Rules page and confirmation sheet
        const { page, show, engine } = opened();
        const act = 'rules.enable';
        const shown: (string | null | undefined)[] = [];
        await component.render(page, async (visitor) => {
            show();

            // When - the owner cancels, then returns and explicitly turns it on
            await visitor.click(field(sentence));
            await visitor.see(focused(button('Cancel')));
            const sheet = document.querySelector('[role="alertdialog"]');
            for (const part of sheet?.querySelectorAll('#sh-d, .cmdline code') ?? []) {
                shown.push(part.textContent);
            }
            await visitor.click(button('Cancel'));
            await visitor.gone(heading('Turn on this rule?'));
            expect(engine.of(act)).toStrictEqual([]);
            await visitor.click(field(sentence));
            await visitor.click(button('Turn on', { exact: true }));
            engine.of(act)[0]?.tell(line({ answer: {} }));
        });

        // Then - the command and the one approved wire request agree on the engine id
        expect(shown).toStrictEqual([`${sentence} ${caveat}`, `spwn rules enable ${id} --yes`]);
        expect(engine.of(act).map(({ input, word }) => [input, word])).toStrictEqual([
            [{ rule: id }, { confirmed: true }],
        ]);
    });
});
