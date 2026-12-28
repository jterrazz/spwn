import { context, setup } from '../../../__tests__/rules/calls.ts';

function runner() {
    const { call, shelf } = setup();
    const freed: string[] = [];
    const tick = async (at: Date, candidate: string) => {
        const { rules } = setup(shelf);
        await rules.actions.night(context, {
            at,
            host: true,
            hour: async () => undefined,
            creation: async () => await Promise.resolve('this-mac'),
            differs: async () => false,
            security: async () => undefined,
            alone: () => () => undefined,
            machines: async () => await Promise.resolve([]),
            images: async () =>
                await Promise.resolve([candidate].map((name) => ({ name, guest: name }))),
            free: async ({ name }) => {
                freed.push(name);
            },
            remove: async () => {
                throw new Error('unexpected removal');
            },
        });
    };
    return { shelf, tick, freed, call };
}

async function correction() {
    const { call, tick, freed } = runner();
    await call('rules.enable', { rule: 'images' }, true);
    const first = new Date(2026, 11, 13, 3);
    const second = new Date(2026, 11, 20, 3);
    await tick(first, 'first');
    await tick(second, 'second');
    await tick(first, 'new-after-rollback');
    await tick(second, 'new-on-recovery');
    await tick(new Date(2026, 11, 27, 3), 'third');
    expect(freed).toStrictEqual(['first', 'second', 'third']);
}

async function concurrent() {
    const { call, tick, freed, shelf } = runner();
    await call('rules.enable', { rule: 'images' }, true);
    const date = new Date(2026, 11, 20, 3);
    await Promise.all([tick(date, 'available'), tick(date, 'available')]);
    const before = await shelf.list(context, 'rules.nights');
    await tick(new Date(2026, 11, 13, 3), 'replacement');
    const after = await shelf.list(context, 'rules.nights');
    expect([freed, after]).toStrictEqual([['available'], before]);
}

async function months() {
    const { call, tick, freed, shelf } = runner();
    await call('rules.enable', { rule: 'images' }, true);
    shelf.plant(
        'rules.nights',
        'this-mac/images',
        new TextEncoder().encode('{"kind":"rule-night","date":"2026-9-27"}'),
    );
    await tick(new Date(2026, 8, 6, 3), 'september');
    await tick(new Date(2026, 9, 4, 3), 'october');
    await tick(new Date(2026, 8, 27, 3), 'again');
    await tick(new Date(2026, 9, 11, 3), 'october-eleven');
    await tick(new Date(2026, 9, 4, 3), 'october-four');
    await tick(new Date(2027, 0, 3, 3), 'january');
    await tick(new Date(2026, 11, 27, 3), 'december');
    expect(freed).toStrictEqual(['october', 'october-eleven', 'january']);
}

describe('claims', () => {
    test('simultaneous jobs take one claim and rollback preserves the stored bytes', concurrent);

    test('a reopened shelf never replays a Sunday after a clock correction', correction);

    test('calendar order holds across unpadded dates, months and years', months);
});
