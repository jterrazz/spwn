import { describe, expect, test } from 'vitest';

import { isUnserved, servedOf } from '../../../../../application/fleet/read.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';

const [MAC, DEV, BENCH] = FLEET.machines;

const checked = (files: Readonly<Record<string, string>>) => ({
    at: '2026-12-13T10:00:00Z',
    machines: Object.entries(files).map(([machine, machinefile]) => ({
        device: 'this-mac',
        machine,
        machinefile,
        observed: {},
        rows: [],
    })),
});

function following(machines: readonly object[]) {
    const engine = holding();
    const timer = clock();
    const reads = heard(engineFleet({ timer, transport: engine.transport }).devices);
    engine.of('machines.list')[0]?.tell(line({ answer: { machines } }));
    const seen = () => {
        const [mac] = valueOf(last(reads));
        return servedOf(mac?.machines) ?? [];
    };
    return { engine, reads, seen, timer };
}

describe('followed', () => {
    test('a machine is Linux or macOS as the list says, and nothing where it says none or an unknown word', () => {
        // Given - a list with both systems, one without the key and one with an unknown word
        const { seen } = following([
            MAC ?? {},
            { ...DEV, system: 'linux' },
            { ...BENCH, system: 'macos' },
            { ...DEV, id: 'unsaid', name: 'unsaid' },
            { ...DEV, id: 'unknown', name: 'unknown', system: 'plan9' },
        ]);

        // Then - every machine is drawn, and only the known systems are said
        expect(seen().map((one) => [one.id, servedOf(one.system)])).toStrictEqual([
            ['m1', 'linux'],
            ['m2', 'macos'],
            ['unsaid', undefined],
            ['unknown', undefined],
        ]);
    });

    test('a machine is what its Machinefile says, joined by its id once the checks are read', () => {
        // Given - the machines, drawn before the checks answer
        const { engine, reads, seen } = following(FLEET.machines);
        expect(seen().every((one) => isUnserved(one.machinefile))).toBe(true);

        // When - the checks name the file of one machine, none of the other, and the Mac's own
        const answer = checked({ 'this-mac': 'host.yaml', m1: '@spwn/developer', m2: '' });
        engine.of('checks.list')[0]?.tell(line({ answer }));

        // Then - each says its own, and the one that follows none says nothing
        expect(seen().map((one) => servedOf(one.machinefile))).toStrictEqual([
            '@spwn/developer',
            undefined,
        ]);
        const [mac] = valueOf(last(reads));
        expect(servedOf(mac?.machinefile ?? '')).toBe('host.yaml');
    });

    test('a machine is still drawn when the checks fail, with no failure of its own', () => {
        // Given - the machines, and the checks asked beside them
        const { engine, reads, seen } = following(FLEET.machines);

        // When - the checks cannot be read
        const failure = { code: 'checks.unread', when: 'they could not be read' };
        engine.of('checks.list')[0]?.tell(line({ failure }));

        // Then - the machines stand
        expect(last(reads)).toMatchObject({ kept: false, kind: 'read' });
        expect(seen().map((one) => one.id)).toStrictEqual(['m1', 'm2']);
    });

    test('a machine has a colour of its own on every bar', () => {
        // Given - two machines
        const { seen } = following(FLEET.machines);

        // Then - two colours
        const colours = seen().map((one) => servedOf(one.colour) ?? '');
        expect(new Set(colours).size).toBe(2);
        expect(colours.every((one) => /^--k[1-4]$/u.test(one))).toBe(true);
    });
});
