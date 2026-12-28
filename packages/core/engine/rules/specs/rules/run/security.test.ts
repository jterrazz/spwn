import { context } from '../../../__tests__/rules/calls.ts';
import { security } from '../../../composition.ts';

async function commands(dnf: boolean, config: string): Promise<string[]> {
    const commandsRun: string[] = [];
    await security(context, async (_context, ...command) => {
        commandsRun.push(command.join(' '));
        return await Promise.resolve({
            exit: !dnf && command[0] === 'dnf' ? 1 : 0,
            output: config,
        });
    });
    return commandsRun;
}

async function managers(): Promise<void> {
    const origin = 'Unattended-Upgrade::Allowed-Origins:: "Ubuntu:noble-security";';
    const mixed = `${origin}\nUnattended-Upgrade::Allowed-Origins:: "Ubuntu:noble-updates";`;
    const checks = ['dnf --version', 'apt-config dump'];
    const result1 = await commands(true, '');
    expect(result1).toStrictEqual(['dnf --version', 'dnf -y upgrade --security']);
    const result2 = await commands(false, origin);
    expect(result2).toStrictEqual([...checks, 'unattended-upgrade']);
    const result3 = await commands(false, mixed);
    expect(result3).toStrictEqual(checks);
    const result4 = await commands(false, '');
    expect(result4).toStrictEqual(checks);
}

describe('security', () => {
    test('only a security filter or exclusively security origins permit an install', managers);
});
