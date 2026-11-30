import { asked, shell } from '../infrastructure/outbound/shell/macos.ts';
import { compose } from './compose.ts';
import { chosen, launched, starting } from './launch.ts';
import type { Demo } from './launch.ts';

/** The desktop app on macOS, for the launch its process says, over the `demo` its entry hands in, if any. */
export async function desktop(demo: Demo | undefined): Promise<() => void> {
    const { dev, words } = await asked();
    const launch = launched(dev ? 'dev' : 'release', words);
    return compose(starting(shell, launch), chosen(launch, demo, shell)).open(globalThis.document);
}
