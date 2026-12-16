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

async function shadowed(): Promise<void> {
    const { mac, dev, values, stopped } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    stopped.add('dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    stopped.clear();
    const before = await values.get('dev', 'timezone');
    const question = await mac.command('settings', 'unset', 'timezone', '--all');
    const asked = await values.get('dev', 'timezone');
    const answer = await mac.command('settings', 'unset', 'timezone', '--all', '--yes');
    const after = await values.get('dev', 'timezone');
    const pending = await mac.command('settings', 'levels', 'timezone');
    await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const refreshed = await values.get('dev', 'timezone');
    expect(question[2]).toContain('confirmation.needed: 0 machines affected');
    expect([before, asked, after, refreshed]).toStrictEqual([
        ['utc', true],
        ['utc', true],
        ['utc', true],
        ['paris', true],
    ]);
    expect(answer[1]).toContain('"machine":"dev","status":"unchanged"');
    expect(pending[1]).toContain('"pending":true');
    expect(pending[1]).not.toContain('"all":');
}

async function equal(): Promise<void> {
    const { mac } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await mac.command('settings', 'set', 'timezone', 'utc', '--with-machines');
    const question = await mac.command('settings', 'unset', 'timezone', '--with-machines');
    expect(question[2]).toContain('confirmation.needed: 0 machines affected');
}

describe('unset', () => {
    test('removing a shadowed choice leaves a restarted guest pending until refresh', shadowed);

    test('an equal fallback changes no resolved value', equal);

    test('yes removes the nearest choice and reapplies the one above', checkResult);
});
