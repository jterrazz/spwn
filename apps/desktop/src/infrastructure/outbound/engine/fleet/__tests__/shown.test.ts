import { describe, expect, test } from 'vitest';

import { engineFleet } from '../fleet.ts';
import { thisDeviceOf } from '../shown.ts';
import { ABSENT, clock, heard, holding, last, line, valueOf } from './bench.ts';

const FINGERPRINT = 'SHA256:q3J4bNEo6gNTQ5zCe6v0C2mZ5N1fGx8YtE7k9rWb1aU';

describe('shown', () => {
    test('hypervisor.show: its name, its trust and its version, asked once with no input', () => {
        // Given - an engine with a trusted copy
        const engine = holding();
        const time = clock();
        const reads = heard(engineFleet({ timer: time, transport: engine.transport }).hypervisor);

        // When - it answers, then a long time passes
        engine
            .of('hypervisor.show')[0]
            ?.tell(line({ answer: { name: 'Tart', trust: 'trusted', version: '2.42.0' } }));
        time.pass(600_000);

        // Then - the hypervisor, asked once
        expect(valueOf(last(reads))).toStrictEqual({
            name: 'Tart',
            trust: 'trusted',
            version: '2.42.0',
        });
        expect(engine.of('hypervisor.show').map(({ input, word }) => [input, word])).toStrictEqual([
            [{}, {}],
        ]);
    });

    test('hypervisor.show: a copy that says no version is read without one', () => {
        // Given - an engine whose copy is not placed
        const engine = holding();
        const reads = heard(
            engineFleet({ timer: clock(), transport: engine.transport }).hypervisor,
        );

        // When - it answers with no version
        engine
            .of('hypervisor.show')[0]
            ?.tell(line({ answer: { name: 'Tart', trust: 'not-placed' } }));

        // Then - no version
        expect(valueOf(last(reads))).toStrictEqual({ name: 'Tart', trust: 'not-placed' });
    });

    test('hypervisor.show: no engine, a lost call and an answer it cannot read are unread', () => {
        // Given - three engines
        const engines = [holding(), holding(), holding()];
        const reads = engines.map((one) =>
            heard(engineFleet({ timer: clock(), transport: one.transport }).hypervisor),
        );

        // When - one is absent, one is lost, one answers a version that is not a word
        engines[0]?.of('hypervisor.show')[0]?.tell(ABSENT);
        engines[1]?.of('hypervisor.show')[0]?.tell({ kind: 'lost', said: 'the engine stopped' });
        engines[2]
            ?.of('hypervisor.show')[0]
            ?.tell(line({ answer: { name: 'Tart', trust: 'trusted', version: 2 } }));

        // Then - each unread, in its own words
        const retry: unknown = expect.any(Function);
        expect(reads.map((one) => last(one))).toStrictEqual([
            { kind: 'unread', retry, said: 'no engine answers' },
            { kind: 'unread', retry, said: 'the engine stopped' },
            {
                kind: 'unread',
                said: 'the engine answered the hypervisor this desktop cannot read',
            },
        ]);
    });

    test('devices.show: this device by its fingerprint and channels, asked with no device named', () => {
        // Given - an engine with a device key
        const engine = holding();
        const reads = heard(engineFleet({ timer: clock(), transport: engine.transport }).device);

        // When - it answers this Mac
        engine.of('devices.show')[0]?.tell(
            line({
                answer: {
                    channels: ['machines', 'needs'],
                    fingerprint: FINGERPRINT,
                    name: '',
                    paired: '',
                    this: true,
                },
            }),
        );

        // Then - this device, asked once with no input
        expect(valueOf(last(reads))).toStrictEqual({
            channels: ['machines', 'needs'],
            fingerprint: FINGERPRINT,
        });
        expect(engine.of('devices.show').map(({ input }) => input)).toStrictEqual([{}]);
    });

    test("devices.show: a refusal is said in the engine's words; another device or a lost call is unread", () => {
        // Given - three engines
        const engines = [holding(), holding(), holding()];
        const reads = engines.map((one) =>
            heard(engineFleet({ timer: clock(), transport: one.transport }).device),
        );

        // When - one refuses, one answers another device, one is lost
        engines[0]
            ?.of('devices.show')[0]
            ?.tell(
                line({ failure: { code: 'device.rolled-back', when: 'the book was rolled back' } }),
            );
        engines[1]?.of('devices.show')[0]?.tell(
            line({
                answer: {
                    channels: [],
                    fingerprint: FINGERPRINT,
                    name: 'phone',
                    paired: '2026-12-01T00:00:00Z',
                    this: false,
                },
            }),
        );
        engines[2]?.of('devices.show')[0]?.tell({ kind: 'lost', said: 'the engine stopped' });

        // Then - each unread
        expect(reads.map((one) => last(one))).toStrictEqual([
            { kind: 'unread', said: 'the book was rolled back' },
            { kind: 'unread', said: 'the engine answered this device this desktop cannot read' },
            { kind: 'unread', said: 'the engine stopped' },
        ]);
    });

    test('optional hardware fields never stand in for absent measurements', () => {
        // Given - devices.show with its hardware and without
        const answer = { this: true, channels: [], fingerprint: 'example' };
        const hardware = {
            chip: 'M4',
            cores: 18,
            memoryBytes: 64 * 1024 ** 3,
            uptimeSeconds: 9000,
        };
        // Then - zero or invalid cores cannot enable a load warning
        expect(thisDeviceOf({ ...answer, ...hardware })).toStrictEqual({
            channels: [],
            fingerprint: 'example',
            ...hardware,
        });
        expect(thisDeviceOf({ ...answer, cores: 0 })).toStrictEqual({
            channels: [],
            fingerprint: 'example',
        });
    });
});
