import { working } from '../application/gateway/work.ts';
import { asked, macosShell } from '../infrastructure/outbound/shell/macos.ts';
import { compose } from './compose.ts';
import { chosen, launched, starting } from './launch.ts';
import type { Demo } from './launch.ts';

/**
 * The desktop app on macOS, for the launch its process says, over the `demo` its entry hands in, if any; what it
 * begins with no code to await it is kept in the work it holds.
 */
export async function desktop(demo: Demo | undefined): Promise<() => void> {
    const { dev, words } = await asked();
    const launch = launched(dev ? 'dev' : 'release', words);
    const work = working();
    const shell = macosShell(work);
    return compose(starting(shell, launch), chosen(launch, demo, { shell, work })).open(
        globalThis.document,
    );
}
