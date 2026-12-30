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
    // Given - a DNF manager or an APT configuration with varying update origins
    const origin = 'Unattended-Upgrade::Allowed-Origins:: "Ubuntu:noble-security";';
    const mixed = `${origin}\nUnattended-Upgrade::Allowed-Origins:: "Ubuntu:noble-updates";`;
    const checks = ['dnf --version', 'apt-config dump'];

    // When - run the security rule for each manager and configuration
    const dnf = await commands(true, '');
    const securityOnly = await commands(false, origin);
    const ordinaryUpdates = await commands(false, mixed);
    const unknown = await commands(false, '');

    // Then - only security-filtered DNF and security-only APT install anything
    expect(dnf).toStrictEqual(['dnf --version', 'dnf -y upgrade --security']);
    expect(securityOnly).toStrictEqual([...checks, 'unattended-upgrade']);
    expect(ordinaryUpdates).toStrictEqual(checks);
    expect(unknown).toStrictEqual(checks);
}

describe('security', () => {
    test('only a security filter or exclusively security origins permit an install', managers);
});
