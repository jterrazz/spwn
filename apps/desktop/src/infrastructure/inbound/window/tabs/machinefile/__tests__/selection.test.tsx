import { button, component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { line, heard as recorded } from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { heard, drawn as placed } from '../../extensions/__tests__/drawn.tsx';
import { Selection } from '../selection.tsx';
import { module } from '../tab.tsx';
import { fixture, NOW } from './joined.ts';
import { host, places, remote, digest as seatDigest, seats } from './seats.tsx';

const digest = 'abcdef0123456789';

async function retry() {
    // Given - the engine has a last observation but cannot currently read one check
    const machine = 'domekitchen-linux';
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
        // value: an engine that lists no check beside the file, so the last observed ones are drawn.
        machinefile: (on) => (read) =>
            fixture().machinefile(on)((one) => {
                read(
                    one.kind === 'read'
                        ? { ...one, value: { ...one.value, checks: UNSERVED } }
                        : one,
                );
            }),
    };

    // When - retry the unread check from the tab
    const result = await component.render(
        <Overlaying seen={[]}>{placed(<module.Tab machine={machine} />, source, seen)}</Overlaying>,
        async (visitor) => {
            await visitor.click(button('Probe'));
            await visitor.click(button('Check again'));
        },
    );

    // Then - the missing observation remains separate from the tally and only its probe runs again
    expect(result.content.text).toMatch(/1\/2 met\s*1 not read/u);
    const ask = engine.of('checks.run')[0];
    expect([ask?.input, ask?.word]).toStrictEqual([{ machine, only: 'probe' }, {}]);
    ask?.tell(line({ answer: {} }));
}

async function cleanup({ keys, keep }: { keys: readonly string[]; keep: boolean }) {
    // Given - a cleanup preview would take back an old step on domekitchen-linux
    const seen = heard();
    const machine = 'domekitchen-linux';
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

    // When - request cleanup for the selected part of the plan
    await component.render(
        placed(<Selection machine={machine} plan={plan} />, source, seen),
        async (visitor) => {
            if (keep) {
                document.querySelector<HTMLInputElement>('input[type=checkbox]')?.click();
            }
            await visitor.click(
                button(keys.length === 0 ? 'Look for what to remove…' : 'Include removals…'),
            );
        },
    );
    const only = keep ? 'other' : undefined;

    // Then - the review names the removal and binds the typed machine and digest to the write
    expect(previewed).toStrictEqual([[machine, only, true]]);
    const act = seen.asked[0];
    expect(act?.typed).toBe(machine);
    expect(act?.consequences).toStrictEqual([{ text: subject }]);
    expect(act?.command).toStrictEqual({
        line: `spwn-next machinefile apply --on ${machine}${keep ? ' --only other' : ''} --remove --seen ${digest} --confirm ${machine}`,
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

async function unsupported(machine: string) {
    // Given - the current seat has no local Machinefile reader
    const { tab, calls } = seats(false);
    const result = await component.render(tab(machine), async () => {
        await Promise.resolve();
    });

    // Then - the tab explains why review is unavailable and issues no request
    expect(calls).toStrictEqual([]);
    expect(result.content.text).toContain(
        'Machinefiles are available only on This Mac and its local guests.',
    );
    expect(result.content.text).not.toContain('Review changes');
    expect(result.content.text).not.toContain('Include removals');
}

async function guarded() {
    // Given - a remote route has the same spelling as a local display name
    const { fleet, calls } = seats(false);
    recorded(fleet.machinefile(remote));
    const call = { name: 'machinefile.apply', inputs: { machines: [remote], seen: [seatDigest] } };
    const built = fleet.built(call.name, call);

    // Then - build, preview and apply all reject the ambiguous target without contacting the engine
    await expect(fleet.run(call, { kind: 'yes' })).resolves.toMatchObject({ kind: 'refused' });
    await expect(fleet.preview?.(remote, undefined, true)).rejects.toThrow(
        'Select a change on a local machine.',
    );
    await expect(fleet.preview?.(remote, 'apps', false)).rejects.toThrow(
        'Select a change on a local machine.',
    );
    expect(
        fleet.built('machinefile.follow', {
            name: 'machinefile.follow',
            inputs: { machine: remote, machinefile: 'base' },
        }),
    ).toBe(false);
    expect([built, calls]).toStrictEqual([false, []]);
}

async function local({ machine, remove }: { machine: string; remove: boolean }) {
    // Given - a locally reviewable machine and a plan bound to that seat
    const { tab, seen, calls, fleet } = seats(remove);
    expect(fleet.canReview?.(machine)).toBe(true);

    // When - request review from that machine's tab
    await component.render(tab(machine), async (visitor) => {
        await visitor.click(button(remove ? 'Look for what to remove…' : 'Review changes…'));
    });

    // Then - the command, approval and write carry the same target, selection and reviewed digest
    expect([
        seen.failed,
        seen.asked.length,
        seen.asked[0]?.blocked,
        seen.asked[0]?.typed,
    ]).toStrictEqual([[], 1, false, remove ? machine : undefined]);
    const target = machine === host ? '"This Mac"' : machine;
    expect(seen.asked[0]?.command).toStrictEqual({
        line: `spwn-next machinefile apply --on ${target} ${remove ? '--remove' : '--only apps'} --seen ${seatDigest} ${remove ? `--confirm ${target}` : '--yes'}`,
    });
    const selection = remove ? { remove: 'true' } : { only: 'apps' };
    expect(calls).toStrictEqual([
        ['machinefile.list', { machine }, {}],
        ['machinefile.plan', { machine }, {}],
        [remove ? 'machinefile.apply' : 'machinefile.plan', { machine, ...selection }, {}],
        [
            'machinefile.apply',
            { ...selection, seen: seatDigest },
            remove ? { target: machine, typed: machine } : { target: machine, confirmed: true },
        ],
    ]);
    expect(fleet.built('machines.start', { name: 'machines.start', inputs: { name: host } })).toBe(
        false,
    );
}

describe('selection', () => {
    test.each(['linked:dev', 'missing', 'Studio'])(
        'shows why %s cannot review without local reads',
        unsupported,
    );

    test('rejects a remote route that is also a local display name at every boundary', guarded);

    test.each(places)('reviews and applies the exact local seat %o', local);

    test('keeps advice beside a refused removal without opening approval', async () => {
        const seen = heard();
        // Given - the requested removal preview was too large
        const advice = 'Select fewer groups and request a new preview.';
        const source = {
            ...fixture(),
            preview: async () => {
                throw new Error(advice);
            },
        };
        const plan = { keys: ['apps'], steps: ['apps'], digest: 'before' };
        const result = await component.render(
            placed(<Selection machine={host} plan={plan} />, source, seen),
            async (visitor) => {
                await visitor.click(button('Include removals…'));
            },
        );
        // Then - keep the next action visible with the selection
        expect(result.content.text).toContain(advice);
        expect(seen.asked).toStrictEqual([]);
    });

    test.each([
        [[], 'Nothing to change.', 'Look for what to remove…', false],
        [['apps'], 'Tick what to leave as it is.', 'Include removals…', true],
    ] as const)(
        'with %o planned, says so and offers what can be done',
        async (keys, said, removal, reviewed) => {
            // Given - a plan of a machine, with these groups to change
            const plan = { digest: 'before', keys, steps: keys };

            // When - it is drawn
            const result = await component.render(
                placed(<Selection machine={host} plan={plan} />, fixture(), heard()),
                async (visitor) => {
                    await visitor.see(button(removal));
                },
            );

            // Then - its sentence, a review only of something, and removals in reach
            expect(result.content.text).toContain(said);
            expect(result.content.text.includes('Review changes…')).toBe(reviewed);
            expect(result.html.text).not.toContain('disabled');
        },
    );

    test('retries an observed unknown without counting it', retry);

    test.each([
        { keys: [], keep: false },
        { keys: ['another'], keep: false },
        { keys: ['keep', 'other'], keep: true },
    ])('reviews cleanup with %o', cleanup);
});
