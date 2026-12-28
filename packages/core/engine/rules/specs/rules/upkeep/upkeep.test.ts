import { setup } from '../../../__tests__/rules/calls.ts';

async function first(): Promise<void> {
    const { call, shelf } = setup();
    const result1 = await call('upkeep.show');
    expect(result1).toStrictEqual({ at: '03:00' });
    const valid = [
        await call('upkeep.set', { at: '00:00' }),
        await call('upkeep.set', { at: '23:59' }),
    ];
    expect(valid).toStrictEqual([{ at: '00:00' }, { at: '23:59' }]);
    const invalid = await Promise.all(
        ['24:00', '3:00', '17:60', ''].map(async (at) => await call('upkeep.set', { at })),
    );
    expect(invalid).toStrictEqual([
        'upkeep.bad-hour',
        'upkeep.bad-hour',
        'upkeep.bad-hour',
        'upkeep.bad-hour',
    ]);
    const result2 = await setup(shelf).call('upkeep.show');
    expect(result2).toStrictEqual({ at: '23:59' });
}

describe('upkeep', () => {
    test('only a whole HH:MM survives reopening', first);
});
