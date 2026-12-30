import type { Levels } from '../../contract/levels.ts';

export function reply([exit, output, error]: readonly [number, string, string]) {
    const body: unknown = JSON.parse(output);
    return { exit, body, error };
}

export const shared = { device: 'This Mac', from: 'all', resolved: 'utc' };

type MachineLevel = Levels['settings'][number]['machines'][number];

// value: the host and lab inherit the fleet time zone in each example. The guest between them varies.
export function timezones(guest: MachineLevel) {
    return {
        settings: [
            {
                name: 'timezone',
                all: 'utc',
                devices: [{ device: 'This Mac' }],
                machines: [
                    { machine: 'This Mac', ...shared },
                    guest,
                    { machine: 'lab', ...shared },
                ],
            },
        ],
    };
}
