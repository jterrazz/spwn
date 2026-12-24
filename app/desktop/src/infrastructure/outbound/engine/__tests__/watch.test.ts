import { describe, expect, test } from 'vitest';

import type { Read } from '../../../../application/fleet/read.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { reviewed } from '../../../../application/fleet/reviewed.ts';
import { DEADLINE, PLAN_DEADLINE } from '../deadline.ts';
import { nextEngine } from '../engine.ts';
import { clock, FLEET, heard, holding, last, line, valueOf } from '../fleet/__tests__/bench.ts';
import { told } from '../fleet/__tests__/told.ts';
import { engineFleet } from '../fleet/fleet.ts';
import { seriesOf } from '../fleet/series.ts';
import { hypervisorOf } from '../hypervisor.ts';
import { actsOf } from '../watched.ts';

function press(read: Read<unknown> | undefined) {
    if (read?.kind === 'read') {
        const button = read.refresh?.retry;
        button?.();
    }
}
const single = { machines: FLEET.machines.slice(0, 2) };
const watch = line({ each: single });
const empty = line({ answer: { devices: [] } });
const lab = line({ answer: { devices: [], linked: [{ name: 'lab' }] } });
const detail = line({ answer: { cpus: 4, memory: 8192 } });
function bench() {
    const timer = clock();
    const engine = holding();
    const fleet = engineFleet({ timer, transport: engine.transport, acts: actsOf() });
    const devices = heard(fleet.devices);
    return { timer, engine, fleet, devices };
}
describe('watch', () => {
    test('silent list after unlink withdraws lab and retries only devices.list', async () => {
        // Given - the successful unlink reopens the watch and the list
        const { timer, engine, fleet, devices } = bench();
        const unlink = { name: 'devices.forget', inputs: { device: 'lab' } };
        engine.of('machines.watch')[0]?.tell(watch);
        engine.of('machines.show')[0]?.tell(detail);
        engine.of('devices.list')[0]?.tell(lab);
        expect(valueOf(last(devices))[1]?.id).toBe('linked:lab');
        const result = fleet.run(unlink, { kind: 'typed', name: 'lab' });
        engine.of('devices.forget')[0]?.tell(line({ answer: {} }));
        await result;
        engine.of('machines.watch')[1]?.tell(watch);
        timer.pass(60_000);
        // Then - no stale link or second unlink, even after a late answer
        const read = last(devices);
        expect(valueOf(read)).toHaveLength(1);
        expect(fleet.built(unlink.name, unlink)).toBe(false);
        press(read);
        engine.of('devices.list')[2]?.tell(empty);
        engine.of('devices.list')[1]?.tell(lab);
        expect(valueOf(last(devices))).toHaveLength(1);
        expect(
            ['devices.list', 'machines.watch', 'devices.forget'].map(
                (name) => engine.of(name).length,
            ),
        ).toStrictEqual([3, 2, 1]);
    });

    test('a list of devices that fails says why, and one press asks it alone again', () => {
        // Given - this device read, and its list of the others refused
        const { engine, devices } = bench();
        const lists = () => engine.of('devices.list');
        engine.of('machines.watch')[0]?.tell(watch);
        lists()[0]?.tell(line({ failure: { code: 'device.broken', when: 'the list is locked' } }));
        const failed = last(devices);
        press(failed);
        press(failed);
        const asked = lists().length;
        lists()[1]?.tell(lab);

        // Then - the reason and its call are told, and the press brings the rows back
        expect(failed).toMatchObject({
            kind: 'read',
            refresh: { call: 'devices.list', kind: 'unread', said: 'the list is locked' },
        });
        expect([asked, engine.of('machines.watch').length]).toStrictEqual([2, 1]);
        expect(valueOf(last(devices))[1]?.id).toBe('linked:lab');
        expect(last(devices)).not.toHaveProperty('refresh');
    });

    test('an act says nothing of its wait once its operation is heard', async () => {
        // Given - an apply whose operation starts after the slow notice
        const { timer, engine, fleet } = bench();
        engine.of('machines.watch')[0]?.tell(watch);
        engine.of('devices.list')[0]?.tell(empty);
        engine.of('machines.show')[0]?.tell(detail);
        const waits: unknown[] = [];
        fleet.waiting?.((read) => {
            waits.push(read);
        });
        const inputs = { machines: ['m1'], seen: ['0123456789abcdef'] };
        const applied = fleet.run({ name: 'machinefile.apply', inputs }, { kind: 'yes' });
        timer.pass(4000);
        const slow = waits.at(-1);
        engine.of('machinefile.apply')[0]?.tell(line({ operation: { id: '1' } }));
        const heardIt = waits.at(-1);
        timer.pass(600_000);
        const long = waits.at(-1);
        engine.of('machinefile.apply')[0]?.tell(line({ answer: {} }));

        // Then - its progress speaks for it, and its outcome is still heard
        expect(slow).toMatchObject({ acting: 'Waiting for the engine to finish.' });
        expect([heardIt, long]).toStrictEqual([undefined, undefined]);
        await expect(applied).resolves.toMatchObject({ kind: 'done' });
    });

    test('a silent changed guest loses its old detail until machines.show recovers', () => {
        // Given - the same guest now has a different power state
        const { timer, engine, devices } = bench();
        const stream = engine.of('machines.watch')[0];
        stream?.tell(watch);
        engine.of('devices.list')[0]?.tell(empty);
        engine.of('machines.show')[0]?.tell(detail);
        const cores = () => {
            const [host] = valueOf(last(devices));
            return servedOf(servedOf(host?.machines)?.[0]?.cpus);
        };
        expect(cores()).toBe(4);
        stream?.tell(
            line({
                each: {
                    machines: [single.machines[0], { ...single.machines[1], state: 'stopped' }],
                },
            }),
        );
        timer.pass(32_000);
        // Then - only this detail retries
        expect(cores()).toBeUndefined();
        const read = last(devices);
        press(read);
        engine.of('machines.show')[2]?.tell(line({ answer: { cpus: 8 } }));
        engine.of('machines.show')[1]?.tell(detail);
        expect(cores()).toBe(8);
        expect(engine.of('machines.watch')).toHaveLength(1);
    });

    test('silent engine status and verdict withdraw ready and resume polling after expiry', () => {
        // Given - one good pair, then silence
        const { timer, engine, fleet } = bench();
        const lines = heard(fleet.engine);
        const answer = (index: number) => {
            engine.of('engine.status')[index]?.tell(line({ answer: { pid: 7 } }));
            engine.of('engine.judge')[index]?.tell(line({ answer: { compatible: true } }));
        };
        answer(0);
        expect(valueOf(last(lines)).state).toBe('running');
        timer.pass(10_000);
        timer.pass(4000);
        // Then - neither a late answer nor just one good half can reinstate ready
        const slow = last(lines);
        timer.pass(28_000);
        answer(1);
        expect([slow, last(lines)]).toMatchObject([
            { kind: 'waiting' },
            { kind: 'unread', said: 'No response.' },
        ]);
        timer.pass(10_000);
        engine.of('engine.status')[2]?.tell(line({ answer: { pid: 7 } }));
        expect(last(lines)?.kind).not.toBe('read');
        engine.of('engine.judge')[2]?.tell(line({ answer: { compatible: true } }));
        expect(valueOf(last(lines)).state).toBe('running');
        expect(engine.asked.filter((one) => one.call.startsWith('engine.'))).toHaveLength(6);
    });

    test('a window refused as holding too much asks again by itself and is ready once answered', () => {
        // Given - an engine that refuses the status and the verdict, as it does a program past its share
        const { timer, engine, fleet } = bench();
        const lines = heard(fleet.engine);
        const refused = line({
            failure: { code: 'engine.busy', when: 'the engine takes no call now' },
        });
        engine.of('engine.status')[0]?.tell(refused);
        engine.of('engine.judge')[0]?.tell(refused);
        const before = valueOf(last(lines)).state;

        // When - the next poll comes, with nobody pressing anything
        timer.pass(30_000);
        engine.of('engine.status')[1]?.tell(line({ answer: { pid: 7 } }));
        engine.of('engine.judge')[1]?.tell(line({ answer: { compatible: true } }));

        // Then - it was not ready, and is
        expect([before, valueOf(last(lines)).state]).toStrictEqual(['unread', 'running']);
    });

    test.each(['removal', 'picked', 'batch'])(
        'a silent %s preview expires and cannot deliver a late digest',
        async (mode) => {
            // Given - an unapproved request that outlives the read deadline
            const { fleet, engine, timer } = told();
            const result =
                mode === 'batch'
                    ? reviewed(
                          { name: 'machinefile.apply', inputs: { machines: ['m1', 'm2'] } },
                          { devices: [], library: [], operations: [], now: 0 },
                          fleet,
                      )
                    : fleet.preview?.('m1', 'apps', mode === 'removal');
            const request = engine.of(
                mode === 'removal' ? 'machinefile.apply' : 'machinefile.plan',
            )[0];
            timer.pass(mode === 'removal' ? DEADLINE : PLAN_DEADLINE);
            // Then - never ask to approve it or advance to the next machine
            expect(request?.word).toStrictEqual({});
            expect(request?.hung()).toBe(true);
            request?.tell(
                line({ answer: { digest: 'abcdef0123456789', steps: [{ does: 'Late' }] } }),
            );
            await expect(result).rejects.toThrow('No response.');
            expect(engine.of('machinefile.plan').length).toBeLessThan(2);
        },
    );

    test('an unread sample with an old disk withholds free space until recovery', () => {
        // Given - the engine retains the last readable disk at the top level
        const disk = { total: 100 * 1024 ** 3, used: 60 * 1024 ** 3 };
        const gap = { unread: 'not running' };
        const sample = { busy: 20, disk };
        const series = (samples: unknown[]) => seriesOf({ disk, samples }, 'cpu')?.disk;
        // Then - no disk, measured, gap and recovery
        expect([
            series([{ busy: 1 }]),
            series([sample]),
            series([sample, gap]),
            series([gap, sample]),
        ]).toStrictEqual([
            { total: 100, free: 40 },
            { total: 100, free: 40 },
            undefined,
            { total: 100, free: 40 },
        ]);
    });

    test('a confirmed apply has its own wait and is never offered for replay', async () => {
        // Given - only the approved act is still pending
        const { timer, engine, fleet } = bench();
        engine.of('machines.watch')[0]?.tell(watch);
        engine.of('devices.list')[0]?.tell(empty);
        engine.of('machines.show')[0]?.tell(detail);
        const waits: unknown[] = [];
        fleet.waiting?.((read) => {
            waits.push(read);
        });
        const applied = fleet.run(
            { name: 'machinefile.apply', inputs: { machines: ['m1'], seen: ['0123456789abcdef'] } },
            { kind: 'yes' },
        );
        timer.pass(4000);
        const slow = waits.at(-1);
        timer.pass(28_000);
        const long = waits.at(-1);
        const act = engine.of('machinefile.apply')[0];
        const open = act?.hung() === false;
        act?.tell(line({ answer: {} }));
        // Then - keep listening for its one outcome without a retry
        expect([slow, long]).toMatchObject([
            { kind: 'waiting', acting: 'Waiting for the engine to finish.' },
            {
                kind: 'waiting',
                acting: 'Still waiting. The action may be running. Do not repeat it.',
            },
        ]);
        expect(long).not.toHaveProperty('retry');
        expect(open).toBe(true);
        await expect(applied).resolves.toMatchObject({ kind: 'done' });
        expect(engine.of('machinefile.apply')).toHaveLength(1);
    });

    test.each([false, true])(
        'a silent frame or plan settles without a late answer, plan %s',
        async (plan) => {
            // Given - the frame and the direct plan caller have no interactive owner
            const timer = clock();
            const engine = holding();
            const frame: unknown[] = [];
            const guide = nextEngine(engine.transport, timer, 'Spwn');
            const read = async () =>
                plan
                    ? await guide.plan({ call: 'plugins.plan', arguments: {} })
                    : hypervisorOf(
                          engine.transport,
                          timer,
                      )((value) => {
                          frame.push(value);
                      });
            const first = read();
            timer.pass(32_000);
            const late = engine.asked[0];
            const good = line({
                answer: plan ? { digest: 'one', steps: [] } : { name: 'Tart', trust: 'trusted' },
            });
            late?.tell(good);
            const next = read();
            engine.asked[1]?.tell(good);
            const replies = [await first, await next];
            const result = plan ? replies : frame;
            // Then - only the fresh caller can see the value
            expect(late?.hung()).toBe(true);
            expect(result).toMatchObject(
                plan ? [{ state: 'refused' }, { state: 'planned' }] : [undefined, { name: 'Tart' }],
            );
        },
    );
});
