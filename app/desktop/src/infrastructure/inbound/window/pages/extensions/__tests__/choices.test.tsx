import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import {
    clock,
    FLEET,
    holding,
    line,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
import { engineFleet } from '../../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../../outbound/engine/watched.ts';
import { drawn, heard } from '../../../tabs/extensions/__tests__/drawn.tsx';
import { Choices } from '../choices.tsx';

const names = ['all', 'shared'];
const follow: NonNullable<Fleet['choices']> = (read) => {
    read({
        kind: 'read',
        at: 1,
        kept: false,
        value: [
            {
                name: 'timezone',
                all: 'UTC',
                shared: 'UTC',
                machines: names.map((machine) => ({
                    machine,
                    value: 'UTC',
                    from: 'machine',
                    pending: false,
                    unknown: false,
                })),
            },
        ],
    });
    return () => undefined;
};

async function choose({ name, set }: { name: string; set: boolean }) {
    const { fleet, engine } = told();
    engine.of('machines.watch')[0]?.tell(
        line({
            each: {
                machines: [
                    ...FLEET.machines,
                    ...names.map((id) => ({ id, name: id, state: 'running' })),
                ],
            },
        }),
    );
    const seen = heard();
    await component.render(drawn(<Choices follow={follow} />, fleet, seen), async (visitor) => {
        await visitor.click(content('Change a setting…'));
        await visitor.see(button('Remove…'));
        const select = document.querySelector<HTMLSelectElement>('select[aria-label="Level"]');
        if (!select) {
            throw new Error('Missing Level');
        }
        select.selectedIndex = [...select.options].findIndex((option) => option.text === name);
        select.dispatchEvent(new Event('change', { bubbles: true }));
        if (set) {
            await visitor.fill(field('New value'), 'Paris');
            await visitor.click(button('Set…'));
        } else {
            await visitor.click(button('Remove…'));
        }
    });
    const act = seen.asked[0];
    expect(act?.title).toBe(`${set ? 'Set' : 'Remove'} timezone for machine ${name}?`);
    expect(act?.command).toStrictEqual({
        line: set
            ? `spwn-next settings set timezone "Paris" --on ${name}`
            : `spwn-next settings unset timezone --on ${name} --yes`,
    });
    const ask = engine.of(set ? 'settings.set' : 'settings.unset')[0];
    expect([ask?.input, ask?.word]).toStrictEqual([
        { name: 'timezone', ...(set ? { value: 'Paris' } : {}) },
        { target: name, confirmed: true },
    ]);
    ask?.tell(line({ answer: {} }));
}
describe('choices', () => {
    test('a stalled refresh after an action shows its age and recovers in place', async () => {
        // Given - the editor was visible before the engine stopped answering
        const timer = clock();
        const engine = holding();
        const acts = actsOf();
        const fleet = engineFleet({ timer, transport: engine.transport, acts });
        if (fleet.choices === undefined) {
            throw new Error('Missing choices');
        }
        const row = { name: 'timezone', devices: [], machines: [], all: 'UTC' };
        const answer = line({ answer: { settings: [row] } });
        const requests = () => engine.of('settings.levels');
        let notice: null | string | undefined;
        const result = await component.render(
            drawn(<Choices follow={fleet.choices} />, fleet, heard()),
            async (visitor) => {
                requests()[0]?.tell(answer);
                await visitor.click(content('Change a setting…'));
                await visitor.see(button('Remove…'));
                acts.answered();
                timer.pass(4000);
                await visitor.see(button('Try again'));
                await visitor.gone(button('Remove…'));
                notice = document.querySelector('.notice')?.textContent;
                await visitor.click(button('Try again'));
                requests()[2]?.tell(answer);
                requests()[1]?.tell(line({ answer: { settings: [] } }));
                await visitor.see(button('Remove…'));
            },
        );
        // Then - one dated wait, then only the new editor
        expect(notice).toContain('Last read at');
        expect(requests()[1]?.hung()).toBe(true);
        expect(result.html.text).not.toContain('Try again');
        expect(result.errors.text).toBe('');
    });

    test('says the level each value comes from, and offers no button where none sets one', async () => {
        // Given - one setting resolved at each level, and one no level sets
        const levels = ['all', 'device-with', 'machine', 'none'];
        const machines = levels.map((from) => ({
            machine: `on-${from}`,
            from,
            ...(from === 'none' ? {} : { resolved: 'UTC' }),
            pending: from === 'none',
            unknown: false,
        }));
        const unset = { machine: 'on-none', from: 'none', pending: false, unknown: false };
        const given: NonNullable<Fleet['choices']> = (read) => {
            const value = [
                { name: 'timezone', machines },
                { name: 'restart-after-power-cut', machines: [unset] },
            ];
            read({ kind: 'read', at: 1, kept: false, value });
            return () => undefined;
        };
        let named: unknown;
        const { fleet } = told();
        const result = await component.render(
            drawn(<Choices follow={given} />, fleet, heard()),
            async (visitor) => {
                document.querySelector<HTMLElement>('.held > summary')?.click();
                await visitor.see(button('Changed here, on-machine'));
                named = [...document.querySelectorAll('.held .row button')].map((one) => [
                    one.textContent,
                    one.getAttribute('aria-label'),
                ]);
            },
        );

        // Then - each button names its level and its machine, and the last machine says it holds nothing
        expect(named).toStrictEqual([
            ['From All machines', 'From All machines, on-all'],
            ['From This Mac and its machines', 'From This Mac and its machines, on-device-with'],
            ['Changed here', 'Changed here, on-machine'],
            ['Refresh…', 'Refresh… on-none'],
        ]);
        expect(result.content.text).toMatch(/on-none\s*Not set/u);
        expect(result.content.text).not.toMatch(/\bnone\b(?<!on-none)/u);
        // Then - the setting nobody set has no row, and is a choice of the form in words
        expect(result.html.text.match(/class="key"/gu)).toHaveLength(1);
        expect(result.html.text).toContain('>Restart after power cut</option>');
    });

    test.each(
        names.flatMap((name) => [
            { name, set: true },
            { name, set: false },
        ]),
    )('only targets the selected guest %o', choose);
});
