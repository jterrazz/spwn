import { setup } from '../__setup__/calls.ts';

test('only a whole HH:MM survives reopening', async () => {
    const { call, shelf } = setup();
    expect(await call('upkeep.show')).toStrictEqual({ at: '03:00' });
    for (const at of ['00:00','23:59']) {
        expect(await call('upkeep.set', { at })).toStrictEqual({ at });
    }
    for (const at of ['24:00','3:00','17:60','']) {
        expect(await call('upkeep.set', { at })).toBe('upkeep.bad-hour');
    }
    expect(await setup(shelf).call('upkeep.show')).toStrictEqual({ at: '23:59' });
});
