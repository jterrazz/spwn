import { setup } from '../../../__tests__/rules/calls.ts';

async function first(): Promise<void> {
    // Given - a new schedule with the default upkeep time
    const { call, shelf } = setup();

    // When - read the default, set each endpoint, try invalid times and reopen the schedule
    const initial = await call('upkeep.show');
    const valid = [
        await call('upkeep.set', { at: '00:00' }),
        await call('upkeep.set', { at: '23:59' }),
    ];
    const invalid = await Promise.all(
        ['24:00', '3:00', '17:60', ''].map(async (at) => await call('upkeep.set', { at })),
    );
    const reopened = await setup(shelf).call('upkeep.show');

    // Then - both endpoints are accepted and the last valid choice survives reopening
    expect(initial).toStrictEqual({ at: '03:00' });
    expect(valid).toStrictEqual([{ at: '00:00' }, { at: '23:59' }]);
    expect(invalid).toStrictEqual([
        'upkeep.bad-hour',
        'upkeep.bad-hour',
        'upkeep.bad-hour',
        'upkeep.bad-hour',
    ]);
    expect(reopened).toStrictEqual({ at: '23:59' });
}

describe('upkeep', () => {
    test('only a whole HH:MM survives reopening', first);
});
