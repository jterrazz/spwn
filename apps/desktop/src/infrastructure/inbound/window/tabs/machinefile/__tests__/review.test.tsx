import { button, component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { drawn, heard } from '../../extensions/__tests__/drawn.tsx';
import { Selection } from '../selection.tsx';
import { module } from '../tab.tsx';

const digest = '0123456789abcdef';
const plan = { steps: ['Install'], keys: ['apps'], digest };
const planned = line({ answer: { digest, steps: [{ does: 'Install', key: 'apps' }] } });
const removed = line({
    failure: { code: 'machinefile.unseen', when: 'Review', subject: `${digest}, remove apps` },
});

describe('review', () => {
    test('a silent plan keeps the answered file visible without approval', async () => {
        // Given - the file arrived without a plan
        const { fleet, engine, timer } = told();
        const seen = heard();
        const result = await component.render(
            <Overlaying>{drawn(<module.Tab machine="m1" />, fleet, seen)}</Overlaying>,
            async (visitor) => {
                engine.of('machinefile.list')[0]?.tell(
                    line({
                        answer: {
                            files: [{ file: 'dev.yaml', source: 'project', matches: false }],
                        },
                    }),
                );
                timer.pass(4000);
                await visitor.see(button('Try again'));
            },
        );
        // Then - keep the name and the file's verdict beside the retry
        expect(result.content.text).toContain('Differs from its Machinefile');
        expect(result.content.text).toContain('dev.yaml');
        expect(result.content.text).not.toContain('Review changes');
        expect(seen.asked).toStrictEqual([]);
    });

    test.each([false, true])(
        'silent preview from a selection with removal %s has one retry',
        async (remove) => {
            // Given - a slow user request and an expired digest
            const { fleet, engine, timer } = told();
            const seen = heard();
            const name = remove ? 'machinefile.apply' : 'machinefile.plan';
            const requests = () => engine.of(name);
            const result = await component.render(
                drawn(<Selection machine="m1" plan={plan} />, fleet, seen),
                async (visitor) => {
                    await visitor.click(button(remove ? 'Include removals…' : 'Review changes…'));
                    timer.pass(4000);
                    await visitor.see(button('Try again'));
                    timer.pass(remove ? 28_000 : 90_000);
                    await visitor.see(content('The engine did not answer', { exact: false }));
                    await visitor.click(button('Try again'));
                    requests()[0]?.tell(remove ? removed : planned);
                    requests()[1]?.tell(remove ? removed : planned);
                },
            );
            // Then - only the replacement reached approval
            expect(requests()[0]?.hung()).toBe(true);
            expect(
                requests()
                    .slice(0, 2)
                    .map((one) => one.word),
            ).toStrictEqual([{}, {}]);
            expect(seen.asked.map((ask) => ask.call.inputs.seen)).toStrictEqual([[digest]]);
            expect(
                engine.of('machinefile.apply').filter((one) => one.word?.target !== undefined),
            ).toHaveLength(1);
            expect(result.errors.text).toBe('');
        },
    );

    test('changing the selection retires an unanswered digest', async () => {
        // Given - a press and a different set of keys
        const { fleet, engine } = told();
        const seen = heard();
        await component.render(
            drawn(<Selection machine="m1" plan={plan} />, fleet, seen),
            async (visitor) => {
                await visitor.click(button('Review changes…'));
                document.querySelector<HTMLInputElement>('input[type=checkbox]')?.click();
                engine.of('machinefile.plan')[0]?.tell(planned);
            },
        );
        // Then - no prompt for the earlier selection
        expect(engine.of('machinefile.plan')[0]?.hung()).toBe(true);
        expect(seen.asked).toStrictEqual([]);
    });
});
