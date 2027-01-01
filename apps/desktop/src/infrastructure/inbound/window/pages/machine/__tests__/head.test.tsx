import { button, component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet, Ran } from '../../../../../../application/fleet/gateway.ts';
import { hm } from '../../../../../../application/fleet/said.ts';
import { fleetOf, NOW } from '../../../overlays/__tests__/world.ts';
import { Overlaid } from '../../../overlays/overlaid.tsx';
import { module as machinePage } from '../page.tsx';

const headVerb = () => document.querySelector<HTMLButtonElement>('.mh .acts .btn');
const headSaid = () => document.querySelector('.mh .away2')?.textContent;

const ADVICE = 'Open Spwn on the other Mac and check SSH access.';

describe('head', () => {
    test('a try at a Mac that is away says that it tries, then when it last did', async () => {
        // Given - the page of a machine on a Mac that is away, and an engine that answers when it is told to
        globalThis.history.replaceState(null, '', '#/machine/strand-superstructure/overview');
        const tried = Promise.withResolvers<Ran>();
        const calls: unknown[] = [];
        const fleet: Fleet = {
            ...fleetOf(),
            run: async (call) => {
                calls.push([call.name, call.inputs]);
                return await tried.promise;
            },
        };
        const seen: (null | string | undefined)[] = [];
        await component.render(
            <Overlaid clock={() => NOW} fleet={fleet} pages={[machinePage]} tabs={[]} />,
            async (visitor) => {
                await visitor.see(content('Last checked Dec 10, 10:00'));
                seen.push(document.body.textContent.match(/Last checked/gu)?.length.toString());

                // When - it is tried again, with no question, and gives no answer
                await visitor.click(button('Try again', { exact: true }));
                await visitor.see(content('Trying…'));
                seen.push(headVerb()?.textContent, headVerb()?.disabled.toString());
                tried.resolve({ kind: 'refused', said: ADVICE, unanswered: true });
                await visitor.see(content(`No answer at ${hm(NOW)}.`, { exact: false }));
                const elsewhere = String(document.querySelector('.refusal, .act-result'));
                seen.push(headVerb()?.textContent, headSaid(), elsewhere);
            },
        );

        // Then - its Mac was asked once, the date was said once, and the last try is dated
        expect(calls).toStrictEqual([['devices.reach', { device: 'mac-mini-old' }]]);
        expect(seen.map((one) => one?.trim())).toStrictEqual([
            '1',
            'Trying…',
            'true',
            'Try again',
            `No answer at ${hm(NOW)}. Check that Mac mini (old) is on, awake and connected to the network, with Spwn open.`,
            'null',
        ]);
    });

    test('a try that fails for another reason keeps its own line', async () => {
        // Given - the same page, and an engine that refuses to try
        globalThis.history.replaceState(null, '', '#/machine/strand-superstructure/overview');
        const fleet: Fleet = {
            ...fleetOf(),
            run: async () => await Promise.resolve({ kind: 'refused', said: 'no such device' }),
        };
        const drawn: (string | undefined)[] = [];
        await component.render(
            <Overlaid clock={() => NOW} fleet={fleet} pages={[machinePage]} tabs={[]} />,
            async (visitor) => {
                await visitor.click(button('Try again', { exact: true }));
                await visitor.see(content('no such device'));
                drawn.push(document.querySelector('.refusal')?.textContent, headSaid());
            },
        );

        // Then - the reason is drawn, and the header advises nothing the engine did not
        expect(drawn[0]).toBe('no such device');
        expect(drawn[1]).toMatch(/Last tried [\d:]+\.$/u);
    });

    test('the keyboard stays on a fact when an answer gives it its name', async () => {
        // Given - the page of a machine whose Machinefile has no title yet, the Library still being read
        globalThis.history.replaceState(null, '', '#/machine/tmp-bench9/overview');
        const base = fleetOf();
        const waits: (() => void)[] = [];
        const fleet: Fleet = {
            ...base,
            library: (tell) => {
                const stops: (() => void)[] = [];
                waits.push(() => {
                    stops.push(base.library(tell));
                });
                return () => {
                    stops.at(0)?.();
                };
            },
        };
        const seen: (boolean | null | string | undefined)[] = [];
        await component.render(
            <Overlaid clock={() => NOW} fleet={fleet} pages={[machinePage]} tabs={[]} />,
            async (visitor) => {
                await visitor.see(button('· bench', { exact: true }));
                const held = document.querySelector<HTMLElement>('.facts > .lnk');
                held?.focus();
                seen.push(held?.textContent);

                // When - the Library answers
                for (const answered of waits) {
                    answered();
                }
                await visitor.gone(button('· bench', { exact: true }));
                seen.push(held?.textContent === 'bench', document.activeElement === held);
            },
        );

        // Then - the same fact has its title, and the keyboard is still on it
        expect(seen).toStrictEqual(['bench', false, true]);
    });
});
