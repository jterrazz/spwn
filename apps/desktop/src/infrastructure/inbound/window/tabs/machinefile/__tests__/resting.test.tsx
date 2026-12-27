import { describe, expect, test } from 'vitest';

import type { Check } from '../../../../../../application/fleet/model.ts';
import { restedOf } from '../resting.tsx';
import { seenOf } from '../seen.ts';
import type { Seen, Setting } from '../seen.ts';
import { joinedOf, NOW } from './joined.ts';

const outdated = (name: string): Check => ({
    app: { manager: 'apt', plugin: `@spwn/${name}`, state: 'outdated' },
    area: 'Programs',
    at: NOW,
    check: '',
    fix: { where: '' },
    have: '1.0',
    id: name,
    name,
    state: 'fail',
    want: '1.1',
});

// value: the tab of a machine whose two apps are old.
function behind(machine: string): Seen {
    const { machinefile, ...view } = joinedOf(machine);
    if (machinefile.kind !== 'read') {
        throw new Error('missing Machinefile');
    }
    const checks = [outdated('git'), outdated('jq')];
    return seenOf({
        ...view,
        machinefile: { ...machinefile, value: { ...machinefile.value, checks } },
    });
}

const verbs = ({ areas }: Seen): readonly Setting['verb'][] =>
    areas.flatMap(({ open, update }) => [...open.map(({ verb }) => verb), update]);

describe('resting', () => {
    test('a machine that runs updates each, and both at once', () => {
        // Given - two old apps on a guest
        const seen = behind('domekitchen-linux');

        // Then - each has its update, and so have they together
        expect(verbs(seen)).toMatchObject([
            { kind: 'act', label: 'Update…' },
            { kind: 'act', label: 'Update…' },
            { kind: 'act', label: 'Update all 2…' },
        ]);
    });

    test('a machine at rest says to start it, and updates none', () => {
        // Given - the same two, as they were last read
        const seen = restedOf(behind('domekitchen-linux'));

        // Then - no button is left
        const said = { kind: 'elsewhere', said: 'Start it to update it' };
        expect(verbs(seen)).toStrictEqual([said, said, undefined]);
    });

    test('a device is updated as a guest is', () => {
        // Given - the same two on the Mac itself
        const seen = behind('mac-mini');

        // Then - each has its update, asked of that device
        expect(verbs(seen)).toMatchObject([
            { call: { inputs: { on: 'mac-mini' } }, kind: 'act', label: 'Update…' },
            { call: { inputs: { on: 'mac-mini' } }, kind: 'act', label: 'Update…' },
            { kind: 'act', label: 'Update all 2…' },
        ]);
    });
});
