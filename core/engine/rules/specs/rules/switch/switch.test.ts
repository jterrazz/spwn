import { setup } from '../__setup__/calls.ts';

test('only known ids switch, and disabling requires a yes', async () => {
    const { call, shelf, rules } = setup();
    const input = { rule: 'disk' };
    expect(await call('rules.enable', { rule: '1' })).toBe('rules.unknown');
    expect(await call('rules.disable', { rule: 'other' }, true)).toBe('rules.unknown');
    expect(await call('rules.enable', input)).toMatchObject({ id: 'disk', on: true });
    expect(await call('rules.disable', input)).toBe('confirmation.needed');
    expect(await setup(shelf).call('rules.list')).toMatchObject({ rules: expect.arrayContaining([expect.objectContaining({ id: 'disk', on: true })]) });
    expect(await call('rules.disable', input, true)).toMatchObject({ id: 'disk', on: false });
    expect(rules.calls.filter((one) => one.meta().far).map((one) => one.meta().name)).toStrictEqual(['rules.list','upkeep.show']);
});
