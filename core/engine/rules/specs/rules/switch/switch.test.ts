import { program } from '../../../../../kernel/configuration/place.ts';
import { given, typed, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { named } from '../../../contract/rules.ts';
import { caveat, context, setup } from '../__setup__/calls.ts';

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

    test.each(['old-benches', 'images'])('%s requires a yes after the listed caveat', async (id) => {
        // Given - the owner's shelf before any switch has been touched
        const { call, shelf, rules } = setup();
        const enable = rules.calls.find((one) => one.meta().name === 'rules.enable');
        const input = { rule: id };
        const raw = JSON.stringify(input);
        const before = await call('rules.list');
        const subject = `${named(id).sentence} ${caveat}\n  ${program} rules enable ${id} --yes`;

        // When - enabling is attempted without a yes, with a typed word and with a withheld yes
        for (const attempt of [context, typed(context, id), withheld(given(context))]) {
            await expect(enable?.invoke(attempt, raw)).rejects.toMatchObject({
                mode: { code: 'confirmation.needed' },
                subject,
            });
        }

        // Then - only the yes changes the switch and a later enable asks again
        expect(await shelf.list(context, 'rules.switches')).toStrictEqual([]);
        expect(await setup(shelf).call('rules.list')).toStrictEqual(before);
        const enabled = await call('rules.enable', input, true);
        expect(enabled).toMatchObject({ id, on: true, caveat });
        expect(await call('rules.disable', input)).toBe('confirmation.needed');
        const on: unknown = expect.objectContaining({ id, on: true, caveat });
        const active: unknown = expect.arrayContaining([on]);
        expect(await setup(shelf).call('rules.list')).toMatchObject({ rules: active });
        const disabled = await call('rules.disable', input, true);
        expect(disabled).toMatchObject({ id, on: false });
        await expect(enable?.invoke(context, raw)).rejects.toMatchObject({
            mode: { code: 'confirmation.needed' },
            subject,
        });
        expect(await setup(shelf).call('rules.list')).toStrictEqual(before);
    });

    test.each(['difference', 'security', 'disk', 'accounts'])(
        'enabling %s takes no word and disabling it still needs a yes',
        async (id) => {
            // Given - a rule with no automatic deletion
            const { call } = setup();
            const input = { rule: id };

            // When - only the final request carries a yes
            const enabled = await call('rules.enable', input);
            const missing = await call('rules.disable', input);
            const disabled = await call('rules.disable', input, true);

            // Then - the on and off requests retain their original contracts
            expect(enabled).toMatchObject({ id, on: true });
            expect(missing).toBe('confirmation.needed');
            expect(disabled).toMatchObject({ id, on: false });
        },
    );
});
