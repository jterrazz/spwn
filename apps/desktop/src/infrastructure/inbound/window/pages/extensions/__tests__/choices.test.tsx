import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import {
    ABSENT,
    changed,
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

type Row = { readonly unknown?: boolean; readonly value?: string };

// value: the settings given, drawn, each by its machines' values, and what its rows say folded then unfolded.
async function shown(given: Readonly<Record<string, readonly Row[]>>) {
    const value = Object.entries(given).map(([name, rows]) => ({
        name,
        machines: rows.map((row, at) => ({
            machine: `m${at + 1}`,
            from: row.value === undefined ? 'none' : 'machine',
            pending: false,
            unknown: row.unknown ?? false,
            ...(row.value === undefined ? {} : { resolved: row.value, value: row.value }),
        })),
    }));
    const { fleet } = told();
    const page: { folded: (null | string)[][]; hint: string; unfolded: (null | string)[] } = {
        folded: [],
        hint: '',
        unfolded: [],
    };
    await component.render(
        drawn(
            <Choices
                follow={(read) => {
                    read({ kind: 'read', at: 1, kept: false, value });
                    return () => undefined;
                }}
            />,
            fleet,
            heard(),
        ),
        async (visitor) => {
            const all = [...document.querySelectorAll<HTMLElement>('.choice > summary')];
            page.folded = all
                .slice(0, -1)
                .map((one) => [...one.querySelectorAll('b, .now')].map((part) => part.textContent));
            for (const one of all) {
                one.click();
            }
            await visitor.see(button('Set…'));
            page.unfolded = [...document.querySelectorAll('.choice .row .tx > b + span')].map(
                (one) => one.textContent,
            );
            const select = document.querySelector<HTMLSelectElement>('select[aria-label="Level"]');
            if (select !== null) {
                select.value = 'machine:m1';
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
            await visitor.see(button('Remove…'));
            page.hint = document.querySelector<HTMLInputElement>('input')?.placeholder ?? '';
        },
    );
    return page;
}

async function choose({ name, set }: { name: string; set: boolean }) {
    // Given - several running machines are available for a time zone override
    const { fleet, engine } = told();
    const seen = heard();
    const more = names.map((id) => ({ id, name: id, state: 'running' }));
    await changed(engine, 'machines.list', { answer: { machines: [...FLEET.machines, ...more] } });

    // When - choose a machine and submit the change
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

    // Then - the confirmation, command and approved engine request target the selected machine
    expect(act?.title).toBe(`${set ? 'Set' : 'Remove'} Time zone for machine ${name}?`);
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
    test('an engine that stops answering leaves the settings dated, and they recover in place', async () => {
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
        const listed = () => {
            for (const what of ['machines', 'devices', 'checks']) {
                engine
                    .of(`${what}.list`)
                    .at(-1)
                    ?.tell(line({ answer: { [what]: [] } }));
            }
        };
        let notice: null | string | undefined;
        const result = await component.render(
            drawn(<Choices follow={fleet.choices} />, fleet, heard()),
            async (visitor) => {
                requests()[0]?.tell(answer);
                await visitor.click(content('Change a setting…'));
                await visitor.see(button('Remove…'));
                listed();
                engine.of('facts.watch').at(-1)?.tell(ABSENT);
                timer.pass(1000);
                listed();
                timer.pass(4000);
                listed();
                await visitor.see(button('Try again'));
                await visitor.see(button('Remove…'));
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
                document.querySelector<HTMLElement>('.choice > summary')?.click();
                await visitor.see(button('Changed here, on-machine'));
                named = [...document.querySelectorAll('.choice .row button')].map((one) => [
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

    test.each([
        [['UTC', 'UTC'], 'UTC'],
        [['UTC', 'Paris'], 'UTC · Paris'],
        [['UTC', 'Paris', 'Tokyo'], 'Differs by machine'],
    ])('folded, the values %j are said as %s', async (values, said) => {
        // Given - one setting of these machines
        const page = await shown({ timezone: values.map((value) => ({ value })) });

        // Then - two at most are said, and each is there once unfolded
        expect(page.folded).toStrictEqual([['Time zone', said]]);
        expect(page.unfolded).toStrictEqual(values);
    });

    test('a machine nobody could read says so, folded and unfolded', async () => {
        // Given - a setting one machine holds and another did not answer for
        const page = await shown({ timezone: [{ value: 'UTC' }, { unknown: true }] });

        // Then - it is never drawn as not set
        expect(page.folded).toStrictEqual([['Time zone', 'UTC · Could not be read']]);
        expect(page.unfolded).toStrictEqual(['UTC', 'Could not be read']);
    });

    test('two settings of one title are told apart by their keys', async () => {
        // Given - two plugins whose settings read alike, and one alone
        const page = await shown({
            timezone: [{ value: 'UTC' }],
            'Time-zone': [{ value: 'Paris' }],
            hostname: [{ value: 'lab' }],
        });

        // Then - the key is said only where the title is shared
        expect(page.folded.map(([title]) => title)).toStrictEqual([
            'Time zone (timezone)',
            'Time zone (Time-zone)',
            'Name on the network',
        ]);
    });

    test.each([
        ['registry-token', 'short'],
        ['endpoint', `ghp_${'a1'.repeat(18)}`],
    ])('the secret of %s waits until its setting is unfolded', async (name, value) => {
        // Given - a value a person should not read over a shoulder
        const page = await shown({ [name]: [{ value }] });

        // Then - it is hidden in the folded row and in the form, and whole once unfolded
        expect(page.folded[0]?.[1]).toBe('Hidden');
        expect(page.hint).toBe('Hidden');
        expect(page.unfolded).toStrictEqual([value]);
    });

    test.each(
        names.flatMap((name) => [
            { name, set: true },
            { name, set: false },
        ]),
    )('only targets the selected guest %o', choose);
});
