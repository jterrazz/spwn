import { describe, expect, test } from 'vitest';

import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import { nextEngine } from '../../engine.ts';
import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { ABSENT, clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';

const SHOWN = {
    cpus: 8,
    id: 'm1',
    memory: 16_384,
    name: 'development-linux',
    pages: [],
    state: 'running',
};

const PAIRED = {
    broken: [],
    changed: false,
    devices: [
        {
            channels: [],
            fingerprint: 'SHA256:x',
            name: 'macbook-pro',
            paired: '2026-12-01T00:00:00Z',
        },
    ],
    fingerprint: 'SHA256:y',
    unchecked: false,
};

describe('devices', () => {
    test('this device carries the machines the watch tells, each completed once by machines.show', () => {
        // Given - an engine whose watch tells the fleet
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);

        // When - the watch tells one document, then machines.show answers the first machine
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        engine.of('machines.show')[0]?.tell(line({ answer: SHOWN }));

        // Then - this device, and its machines with what the engine served
        const [here] = valueOf(last(reads));
        const machines = servedOf(here?.machines) ?? [];
        expect([here?.id, here?.name, here?.local]).toStrictEqual(['this-mac', 'Mac mini', true]);
        expect(
            machines.map((m) => [
                m.id,
                m.name,
                m.power,
                servedOf(m.disk),
                servedOf(m.life),
                servedOf(m.memory),
                servedOf(m.cpus),
            ]),
        ).toStrictEqual([
            ['m1', 'development-linux', 'running', 120, 'kept', 16, 8],
            ['m2', 'tmp-bench4', 'stopped', undefined, 'temporary', undefined, undefined],
        ]);
        expect(engine.of('machines.show').map(({ input }) => input)).toStrictEqual([
            { name: 'm1' },
            { name: 'm2' },
        ]);
        expect([isUnserved(machines[0]?.agent), isUnserved(machines[0]?.cpu)]).toStrictEqual([
            true,
            true,
        ]);
    });

    test('a paired device of devices.list is drawn with its machines unserved', () => {
        // Given - an engine whose watch tells the fleet
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));

        // When - devices.list answers one paired device
        engine.of('devices.list')[0]?.tell(line({ answer: PAIRED }));

        // Then - the paired device, with its machines and its reach unserved
        const [, paired] = valueOf(last(reads));
        expect([
            paired?.name,
            paired?.local,
            isUnserved(paired?.machines),
            isUnserved(paired?.reach),
        ]).toStrictEqual(['macbook-pro', false, true, true]);
    });

    test('a watch that breaks after it told keeps the devices, said kept; one never told says why', () => {
        // Given - two engines, one that told the fleet
        const told = holding();
        const never = holding();
        const keptReads = heard(engineFleet({ timer: clock(), transport: told.transport }).devices);
        const unreadReads = heard(
            engineFleet({ timer: clock(), transport: never.transport }).devices,
        );
        told.of('machines.watch')[0]?.tell(line({ each: FLEET }));

        // When - both go absent
        told.of('machines.watch')[0]?.tell(ABSENT);
        never.of('machines.watch')[0]?.tell(ABSENT);

        // Then - kept, and unread with the window's words for an absent engine
        expect(last(keptReads)).toMatchObject({ kept: true, kind: 'read' });
        expect(last(unreadReads)).toStrictEqual({ kind: 'unread', said: 'no engine answers' });
    });

    test("a refusal of the watch is said in the engine's words", () => {
        // Given - an engine that refuses the watch
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);

        // When - it refuses
        engine
            .of('machines.watch')[0]
            ?.tell(
                line({ failure: { code: 'machine.host-failed', when: 'the host is unplugged' } }),
            );

        // Then - its sentence
        expect(last(reads)).toStrictEqual({ kind: 'unread', said: 'the host is unplugged' });
    });

    // invariant: a watch the engine refused, as for a Mac with no hypervisor installed, is not asked again every two
    // seconds: it waits a minute, while a failure of the moment is asked again at once.
    test('a watch the engine refused is asked again after a minute, never every two seconds', () => {
        // Given - an engine that refuses the watch for want of tart, and one whose host failed for a moment
        const timer = clock();
        const engine = holding();
        heard(engineFleet({ timer, transport: engine.transport }).devices);
        const moment = clock();
        const failing = holding();
        heard(engineFleet({ timer: moment, transport: failing.transport }).devices);

        // When - each tells its failure, then ten seconds pass, then a minute
        engine.of('machines.watch')[0]?.tell(
            line({
                failure: {
                    code: 'extension.machines-failed',
                    holds: { code: 'machine.no-hypervisor', type: 'refused', when: 'no tart' },
                    type: 'failed',
                    when: 'tart is not installed',
                },
            }),
        );
        failing.of('machines.watch')[0]?.tell(
            line({
                failure: { code: 'machine.host-failed', type: 'failed', when: 'unplugged' },
            }),
        );
        timer.pass(10_000);
        moment.pass(10_000);
        const early = [engine.of('machines.watch').length, failing.of('machines.watch').length];
        timer.pass(50_000);

        // Then - the refused watch waited the minute; the failing one was asked again within the ten seconds
        expect([early, engine.of('machines.watch').length]).toStrictEqual([[1, 2], 2]);
    });

    // invariant: an act the window ran, answered, may be the repair a refusal waited for, as an install is: the refused
    // watch is asked again at once, never after the rest of its minute.
    test('a watch the engine refused is asked again at once when an act the window ran is answered', async () => {
        // Given - one window whose fleet and engine share their acts, and a watch refused for want of tart
        const timer = clock();
        const engine = holding();
        const acts = actsOf();
        const fleet = engineFleet({ acts, timer, transport: engine.transport });
        heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(
            line({
                failure: {
                    code: 'extension.machines-failed',
                    holds: { code: 'machine.no-hypervisor', type: 'refused', when: 'no tart' },
                    type: 'failed',
                    when: 'tart is not installed',
                },
            }),
        );

        // When - an install is pressed and answered, then an act of the fleet is answered
        const installed = nextEngine(engine.transport, timer, 'Spwn', acts).act({
            arguments: {},
            call: 'hypervisor.install',
            confirmed: { kind: 'yes' },
        });
        engine.of('hypervisor.install')[0]?.tell(line({ answer: { installed: true } }));
        await installed;
        const afterInstall = engine.of('machines.watch').length;
        engine.of('machines.watch')[1]?.tell(
            line({
                failure: {
                    code: 'extension.machines-failed',
                    holds: { code: 'machine.no-hypervisor', type: 'refused', when: 'no tart' },
                    type: 'failed',
                    when: 'tart is not installed',
                },
            }),
        );
        const stopped = fleet.run(
            { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
            { kind: 'yes' },
        );
        engine
            .of('machines.stop')[0]
            ?.tell(line({ answer: { id: 'm1', name: 'development-linux', state: 'stopped' } }));
        await stopped;
        const afterStop = engine.of('machines.watch').length;
        timer.pass(60_000);

        // Then - each answer asked the watch again with no time passed, and the breaks they cut never ran
        expect([afterInstall, afterStop, engine.of('machines.watch').length]).toStrictEqual([
            2, 3, 3,
        ]);
    });

    test('a fleet document this desktop cannot read is unread, never a guess', () => {
        // Given - an engine that tells a machine with no id
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).devices);

        // When - it tells it
        engine
            .of('machines.watch')[0]
            ?.tell(line({ each: { machines: [{ name: 'x', state: 'running' }] } }));

        // Then - unread
        expect(last(reads)?.kind).toBe('unread');
    });
});
