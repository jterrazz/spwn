import { fleet } from './__setup__/fleet.ts';

async function checkResult(): Promise<void> {
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    const state1 = await values.get('dev', 'timezone');
    await dev.command('settings', 'set', 'timezone', 'utc', '--on', 'dev');
    const result1 = await dev.command('settings', 'unset', 'timezone', '--on', 'dev', '--yes');
    const state2 = await values.get('dev', 'timezone');
    const result2 = await mac.command('settings', 'unset', 'timezone', '--with-machines');
    expect(result2[2]).toContain('confirmation.needed: 3 machines affected');
    const kept = await values.get('dev', 'timezone');
    const result3 = await mac.command('settings', 'unset', 'timezone', '--with-machines', '--yes');
    const state3 = await values.get('dev', 'timezone');
    const result4 = await mac.command('settings', 'levels', 'timezone');
    expect(result4[1]).not.toContain('"with":');
    await mac.command('settings', 'unset', 'timezone', '--all', '--yes');
    const state4 = await values.get('dev', 'timezone');
    expect([result1[0], result3[0], kept]).toStrictEqual([0, 0, ['paris', true]]);
    expect([state1, state2, state3, state4]).toStrictEqual([
        ['paris', true],
        ['paris', true],
        ['utc', true],
        ['', false],
    ]);
}

describe('unset', () => {
    test('yes removes the nearest choice and reapplies the one above', checkResult);
});
