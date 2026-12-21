import { describe, expect, test } from 'vitest';

import { isUnserved, servedOf } from '../../../../application/fleet/read.ts';
import { fixtureFleet } from '../fleet.ts';
import { clock, latest, value } from './bench.ts';

describe('realFleet', () => {
    test('a single Mac with the fields of the installed extensions and no settings', () => {
        // Given - the read-only Mac at first launch
        const fleet = fixtureFleet({ timer: clock(), variant: 'real' });
        const watch = latest(fleet.devices);
        const devices = watch.value();
        // Then - the live documents lack a file and levels, even with samples, files and a journal
        expect(devices.map((one) => [one.id, one.machines])).toStrictEqual([['This Mac', []]]);
        const file = value(fleet.machinefile('This Mac'));
        expect(isUnserved(file.file)).toBe(true);
        expect(
            value(fleet.extensions).map((one) => [one.id, isUnserved(one.levels)]),
        ).toStrictEqual(
            ['accounts', 'activity', 'awake', 'automations', 'ports', 'servers', 'storage'].map(
                (id) => [id, true],
            ),
        );
        expect(servedOf(value(fleet.health))?.[0]?.checks).toStrictEqual([]);
        watch.stop();
    });

    test('a full store, activity, ports and raw journal entries', () => {
        // Given - real wire documents
        const fleet = fixtureFleet({ timer: clock(), variant: 'real' });
        const watch = latest(fleet.devices);
        const place = watch.value()[0]?.id ?? '';
        const activity = value(fleet.usage(place, 'cpu', '1h'));
        const network = value(fleet.network('This Mac'));
        // Then - full shelves and readings without any configured settings
        expect(value(fleet.library)).toHaveLength(149);
        expect(value(fleet.library).filter((one) => one.kind === 'plugin')).toHaveLength(114);
        expect(servedOf(activity)?.bars).toHaveLength(60);
        expect(servedOf(network)?.ports).toHaveLength(33);
        expect(servedOf(value(fleet.journal))?.[0]).toMatchObject({
            who: 'machines.create',
            result: 'refused',
        });
        watch.stop();
    });
});
