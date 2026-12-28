import { fleet } from '../../../__tests__/setting/fleet.ts';

describe('looks', () => {
    test('the levels of every setting look once at each machine, and an act reads again', async () => {
        // Given - three machines, two public settings, and what each machine was looked at for
        const { births, dev, mac, values } = fleet();

        // When - every level is read, one is set, and they are read again
        const first = await mac.command('settings', 'levels');
        const looked = [values.looks.splice(0).toSorted(), births.splice(0).toSorted()];
        const set = await dev.command('settings', 'set', 'timezone', 'paris', '--on', 'dev');
        const second = await mac.command('settings', 'levels');

        // Then - one look at each machine's values and one at its creation, and the second read says what was set
        expect([first[0], set[0]]).toStrictEqual([0, 0]);
        expect(looked).toStrictEqual([
            ['This Mac', 'dev', 'lab'],
            ['This Mac', 'dev', 'lab'],
        ]);
        expect([first[1]?.includes('paris'), second[1]?.includes('paris')]).toStrictEqual([
            false,
            true,
        ]);
    });
});
