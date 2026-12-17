import { button, component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { line } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { heard, drawn as placed } from '../../extensions/__tests__/drawn.tsx';
import { Selection } from '../selection.tsx';
import { module } from '../tab.tsx';
import { fixture, NOW } from './joined.ts';

const machine = 'development-linux';
const digest = 'abcdef0123456789';

async function retry() {
    const { engine, fleet } = told();
    const seen = heard();
    const health: Fleet['health'] = (read) => {
        read({
            kind: 'read',
            at: NOW,
            kept: false,
            value: [
                {
                    machine,
                    device: 'Mac',
                    machinefile: 'dev',
                    at: NOW,
                    checks: [
                        {
                            id: 'probe',
                            name: 'Probe',
                            area: 'Settings',
                            check: 'probe',
                            want: 'ok',
                            have: '—',
                            state: 'unread',
                            at: NOW,
                            fix: { where: 'Machinefile' },
                        },
                        {
                            id: 'ok',
                            name: 'Known',
                            area: 'Settings',
                            check: 'ok',
                            want: 'ok',
                            have: 'ok',
                            state: 'pass',
                            at: NOW,
                            fix: { where: 'Machinefile' },
                        },
                    ],
                },
            ],
        });
        return () => undefined;
    };
    const source: Fleet = {
        ...fixture(),
        source: 'engine',
        built: fleet.built,
        run: fleet.run,
        health,
    };
    const result = await component.render(
        <Overlaying seen={[]}>{placed(<module.Tab machine={machine} />, source, seen)}</Overlaying>,
        async (visitor) => {
            await visitor.click(button('Probe'));
            await visitor.click(button('Check again'));
        },
    );
    expect(result.content.text).toContain('1/1');
    const ask = engine.of('checks.run')[0];
    expect([ask?.input, ask?.word]).toStrictEqual([{ machine, only: 'probe' }, {}]);
    ask?.tell(line({ answer: {} }));
}

async function cleanup({ keys, keep }: { keys: readonly string[]; keep: boolean }) {
    const seen = heard();
    const previewed: unknown[] = [];
    const applied: unknown[] = [];
    const subject = `${digest}, the plan of dev on ${machine}: old, taken back: remove old (rm old)`;
    const source: Fleet = {
        ...fixture(),
        built: () => true,
        preview: async (on, only, remove) => {
            previewed.push([on, only, remove]);
            return { digest, steps: [subject] };
        },
        run: async (call, answer) => {
            applied.push([call, answer]);
            return { kind: 'done', said: 'Done' };
        },
    };
    const plan = { keys, digest: 'before', steps: keys };
    await component.render(
        placed(<Selection machine={machine} plan={plan} />, source, seen),
        async (visitor) => {
            if (keep) {
                document.querySelector<HTMLInputElement>('input[type=checkbox]')?.click();
            }
            await visitor.click(button('Include removals…'));
        },
    );
    const only = keep ? 'other' : undefined;
    expect(previewed).toStrictEqual([[machine, only, true]]);
    const act = seen.asked[0];
    expect(act?.typed).toBe(machine);
    expect(act?.consequences).toStrictEqual([{ text: subject }]);
    expect(act?.command).toStrictEqual({
        line: `spwn machinefile apply --on ${machine}${keep ? ' --only other' : ''} --remove --seen ${digest} --confirm ${machine}`,
    });
    expect(applied).toStrictEqual([
        [
            {
                name: 'machinefile.apply',
                inputs: {
                    machines: [machine],
                    seen: [digest],
                    remove: 'true',
                    ...(keep ? { only } : {}),
                },
            },
            { kind: 'typed', name: machine },
        ],
    ]);
}

describe('selection', () => {
    test('retries an observed unknown without counting it', retry);

    test.each([
        { keys: [], keep: false },
        { keys: ['another'], keep: false },
        { keys: ['keep', 'other'], keep: true },
    ])('reviews cleanup with %o', cleanup);
});
