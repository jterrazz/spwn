import { setup } from '../__setup__/calls.ts';

async function first(): Promise<void> {
    const { call, shelf, rules } = setup();
    const input = { rule: 'disk' };
    const refused = [
        await call('rules.enable', { rule: '1' }),
        await call('rules.disable', { rule: 'other' }, true),
    ];
    expect(refused).toStrictEqual(['rules.unknown', 'rules.unknown']);
    const enabled = await call('rules.enable', input);
    const missing = await call('rules.disable', input);
    const listing = await setup(shelf).call('rules.list');
    const disabled = await call('rules.disable', input, true);
    expect([enabled, missing, disabled]).toMatchObject([
        { id: 'disk', on: true },
        'confirmation.needed',
        { id: 'disk', on: false },
    ]);
    const item: unknown = expect.objectContaining({ id: 'disk', on: true });
    const found: unknown = expect.arrayContaining([item]);
    expect(listing).toMatchObject({ rules: found });
    expect(rules.calls.filter((one) => one.meta().far).map((one) => one.meta().name)).toStrictEqual(
        ['rules.list', 'upkeep.show'],
    );
}

describe('switch', () => {
    test('only known ids switch, and disabling requires a yes', first);
});
