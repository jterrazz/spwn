import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { fleet } from '../../../__tests__/setting/fleet.ts';

async function checkResult(): Promise<void> {
    const { mac } = fleet();
    mac.commandContext = withheld(background());
    const result1 = await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    expect(result1[2]).toContain('setting.level-unwatched');
    const result2 = await mac.command('settings', 'refresh', 'timezone');
    expect(result2[2]).toContain('setting.level-unwatched');
    const result3 = await mac.command('settings', 'levels', 'timezone');
    expect(result3[1]).not.toContain('"all":');
    const local = await mac.command('settings', 'set', 'timezone', 'utc');
    expect(local[0]).toBe(0);
}

describe('night', () => {
    test('no unwatched level or retry', checkResult);
});
