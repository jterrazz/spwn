import { compose } from './composition/compose.ts';
import { chosen, launched, starting } from './composition/launch.ts';
import { asked, shell } from './infrastructure/outbound/shell/macos.ts';

/**
 * The desktop app on macOS, composed for the launch its process says and opened in the page that loads it: the
 * engine the Mac runs in a release, whatever it was started with; in a build of development, the demo world unless
 * the launch asks for the engine, on the page it asks for when it asks for one. It answers what closes it.
 */
export async function desktop(): Promise<() => void> {
    const { dev, words } = await asked();
    const launch = launched(dev ? 'dev' : 'release', words);
    return compose(starting(shell, launch), chosen(launch)).open(globalThis.document);
}

void desktop();
