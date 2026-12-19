import { button, component, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { FLEET, line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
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
    test.each(
        names.flatMap((name) => [
            { name, set: true },
            { name, set: false },
        ]),
    )('only targets the selected guest %o', choose);
});
