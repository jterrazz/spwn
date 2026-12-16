import type { Context } from '../../../../kernel/confirmation/context.ts';

type Run = (
    context: Context,
    ...command: readonly string[]
) => Promise<{ readonly exit: number; readonly output: string }>;

// invariant: accept only explicit security pockets. Mixed, missing and unrecognized APT configurations do not run.
function onlySecurity(config: string): boolean {
    const origins = config
        .split('\n')
        .filter((line) =>
            /^Unattended-Upgrade::(?:Allowed-Origins|Origins-Pattern)::/iu.test(line),
        );
    return (
        origins.length > 0 &&
        origins.every(
            (line) =>
                /^Unattended-Upgrade::Allowed-Origins:: "[^"]+[-:]security";$/iu.test(line) ||
                /^Unattended-Upgrade::Origins-Pattern:: "[^"]*\blabel=Debian-Security";$/iu.test(
                    line,
                ),
        )
    );
}

export async function security(context: Context, run: Run): Promise<void> {
    const dnf = await run(context, 'dnf', '--version').catch(() => undefined);
    if (dnf?.exit === 0) {
        const updated = await run(context, 'dnf', '-y', 'upgrade', '--security');
        if (updated.exit !== 0) {
            throw new Error('The security update failed.');
        }
        return;
    }
    const config = await run(context, 'apt-config', 'dump').catch(() => undefined);
    if (config?.exit === 0 && onlySecurity(config.output)) {
        const updated = await run(context, 'unattended-upgrade');
        if (updated.exit !== 0) {
            throw new Error('The unattended security update failed.');
        }
    }
}
