import { fleet } from '../../../__tests__/setting/fleet.ts';

async function checkResult(): Promise<void> {
    const { mac, files, values } = fleet();
    files.set('dev', '{"timezone":"paris"}');
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const actual = await values.get('dev', 'timezone');
    expect(actual).toStrictEqual(['', false]);
    const result1 = await mac.command('settings', 'levels', 'timezone');
    expect(result1[1]).toContain('"resolved":"paris"');
}

describe('file', () => {
    test('a Machinefile wins before its plan lands and stays untouched', checkResult);
});
