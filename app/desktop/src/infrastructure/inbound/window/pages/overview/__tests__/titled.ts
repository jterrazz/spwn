import type { MachineChecks } from '../../../../../../application/fleet/model.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { libraryOf } from '../../../../../outbound/engine/fleet/documents.ts';

// value: a Library that titles one check, and a computer an engine says it differs on, by its short name.
export const titled =
    libraryOf({
        sources: [
            {
                source: 'spwn',
                kinds: [
                    {
                        kind: 'plugin',
                        files: [
                            {
                                name: '@spwn/clock-synced',
                                summary: 'The clock.',
                                title: 'Clock check',
                            },
                        ],
                    },
                ],
            },
        ],
    }) ?? [];

export const clock: MachineChecks = {
    checks: [
        {
            area: 'Settings',
            at: 0,
            check: 'clock-synced',
            fix: { where: 'Machinefile' },
            have: 'off',
            id: 'clock-synced',
            name: 'clock-synced',
            state: 'fail',
            want: 'on',
        },
    ],
    device: 'mac-mini',
    machine: 'mac-mini',
    machinefile: '@spwn/desk',
};

// value: a read that has its answer at once.
export function told<T>(value: T): Follow<T> {
    return (heard) => {
        heard({ at: 0, kept: false, kind: 'read', value });
        return () => undefined;
    };
}
