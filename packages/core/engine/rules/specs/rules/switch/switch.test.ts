import { program } from '../../../../../kernel/configuration/place.ts';
import { given, typed, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { caveat, context, setup } from '../../../__tests__/rules/calls.ts';
import { named } from '../../../contract/rules.ts';

async function first(): Promise<void> {
    // Given - a local rule book and the known disk rule
    const { call, shelf, rules } = setup();
    const input = { rule: 'disk' };

    // When - try unknown rules and disable disk with and without confirmation
    const refused = [
        await call('rules.enable', { rule: '1' }),
        await call('rules.disable', { rule: 'other' }, true),
    ];
    const enabled = await call('rules.enable', input);
    const missing = await call('rules.disable', input);
    const listing = await setup(shelf).call('rules.list');
    const disabled = await call('rules.disable', input, true);
    // Then - unknown ids fail, an unconfirmed disable persists no change and only reads are remote
    expect(refused).toStrictEqual(['rules.unknown', 'rules.unknown']);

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

    test('a rule to turn off is said as turned off, never as what it does while on', async () => {
        // Given - a rule that installs updates, turned on
        const { call, rules } = setup();
        const input = { rule: 'security' };
        await call('rules.enable', input);

        // When - it is turned off without a yes
        const disable = rules.calls.find((one) => one.meta().name === 'rules.disable');
        const [refusal] = await Promise.allSettled([
            disable?.invoke(context, JSON.stringify(input)),
        ]);

        // Then - the refusal says it would be turned off
        expect(refusal).toMatchObject({
            reason: {
                mode: { code: 'confirmation.needed' },
                subject: `Turn off this rule: ${named('security').sentence}`,
            },
            status: 'rejected',
        });
    });

    test.each(['old-benches', 'images'])(
        '%s requires a yes after the listed caveat',
        async (id) => {
            // Given - the owner's shelf before any switch has been touched
            const { call, shelf, rules } = setup();
            const enable = rules.calls.find((one) => one.meta().name === 'rules.enable');
            const input = { rule: id };
            const raw = JSON.stringify(input);
            const before = await call('rules.list');
            const subject = `${named(id).sentence} ${caveat}\n  ${program} rules enable ${id} --yes`;

            // When - enabling is attempted without a yes, with a typed word and with a withheld yes
            const attempts = [context, typed(context, id), withheld(given(context))];
            const refusals = await Promise.allSettled(
                attempts.map(async (one) => await enable?.invoke(one, raw)),
            );
            const switches = await shelf.list(context, 'rules.switches');
            const after = await setup(shelf).call('rules.list');

            // Then - each refusal says what the rule does and leaves the shelf untouched
            const refusal = {
                status: 'rejected',
                reason: { mode: { code: 'confirmation.needed' }, subject },
            };
            expect(refusals).toMatchObject([refusal, refusal, refusal]);
            expect(switches).toStrictEqual([]);
            expect(after).toStrictEqual(before);
        },
    );

    test.each(['old-benches', 'images'])(
        '%s needs a new yes after being switched off',
        async (id) => {
            // Given - the owner has agreed to turn on one deletion rule
            const { call, shelf, rules } = setup();
            const input = { rule: id };
            const before = await call('rules.list');
            const enabled = await call('rules.enable', input, true);

            // When - disabling is attempted and approved, then enabling is attempted again
            const missing = await call('rules.disable', input);
            const listing = await setup(shelf).call('rules.list');
            const disabled = await call('rules.disable', input, true);
            const enable = rules.calls.find((one) => one.meta().name === 'rules.enable');
            const refused = await Promise.allSettled([
                enable?.invoke(context, JSON.stringify(input)),
            ]);
            const after = await setup(shelf).call('rules.list');

            // Then - the choice persists until disabled and the next enable repeats the warning
            const on: unknown = expect.objectContaining({ id, on: true, caveat });
            const active: unknown = expect.arrayContaining([on]);
            const subject = `${named(id).sentence} ${caveat}\n  ${program} rules enable ${id} --yes`;
            expect([enabled, missing, disabled]).toMatchObject([
                { id, on: true, caveat },
                'confirmation.needed',
                { id, on: false },
            ]);
            expect(listing).toMatchObject({ rules: active });
            expect(refused).toMatchObject([
                { status: 'rejected', reason: { mode: { code: 'confirmation.needed' }, subject } },
            ]);
            expect(after).toStrictEqual(before);
        },
    );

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
