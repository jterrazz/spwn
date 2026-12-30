import { resolve } from '../level.ts';

const unset = { from: 'none', resolved: undefined } as const;
const fleet = { from: 'all', resolved: 'UTC' } as const;
const group = { from: 'device-with', resolved: 'Paris' } as const;
const localHost = { from: 'machine', resolved: 'Tokyo' } as const;
const localGuest = { from: 'machine', resolved: 'Lima' } as const;

describe('level', () => {
    test.each([
        [undefined, undefined, unset],
        ['UTC', undefined, fleet],
        [undefined, 'Paris', group],
        ['UTC', 'Paris', group],
    ] as const)('fleet %s, group %s', (all, withMachines, inherited) => {
        // Given - shared settings and every combination of local overrides
        const shared = { all, withMachines };
        const choices = [
            { device: undefined, machine: undefined },
            { device: 'Tokyo', machine: undefined },
            { device: undefined, machine: 'Lima' },
            { device: 'Tokyo', machine: 'Lima' },
        ];

        // When - resolve each local combination for both a host and a guest
        const answers = choices.map((local) => [
            resolve({ ...shared, ...local, host: true }),
            resolve({ ...shared, ...local, host: false }),
        ]);

        // Then - each inherits the shared choice until that machine has its own override
        expect(answers).toStrictEqual([
            [inherited, inherited],
            [localHost, inherited],
            [inherited, localGuest],
            [localHost, localGuest],
        ]);
    });
});
