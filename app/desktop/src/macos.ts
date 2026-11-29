import { compose } from './composition/compose.ts';
import { chosen, launched, starting } from './composition/launch.ts';
import { asked, shell } from './infrastructure/outbound/shell/macos.ts';

/**
 * The desktop app on macOS, composed for the launch its process was started with and opened in the page that loads
 * it: the demo world unless the launch asks for the engine the Mac runs, on the page it asks for when it asks for
 * one. It answers what closes it.
 */
export async function desktop(): Promise<() => void> {
    const launch = launched(await asked());
    return compose(starting(shell, launch), chosen(launch)).open(globalThis.document);
}

void desktop();
