import { working } from '../application/gateway/work.ts';
import { asked, macosShell, measured } from '../infrastructure/outbound/shell/macos.ts';
import { compose, failed } from './compose.ts';
import { chosen, firstOpened, launched, starting } from './launch.ts';
import type { Demo } from './launch.ts';

/**
 * The desktop app on macOS, for the launch its process says, over the `demo` its entry hands in, if any; what it
 * begins with no code to await it is kept in the one work it holds, a failure said in the log, and its close waits
 * for every work begun.
 */
export async function desktop(demo: Demo | undefined): Promise<() => Promise<void>> {
    const { app, dev, home, unplaced, words } = await asked();
    // invariant: the window says the name of the app its process names, Tauri's product name, which every channel's
    // invariant: build gives it; a process that names none opens no window, and no name stands in for it.
    if (app === undefined) {
        throw new Error(
            'the process of the desktop named no app, so no window is opened in its name',
        );
    }
    const work = working(failed);
    const mac = await measured();
    const shell = macosShell(work, {
        app,
        ...(home === undefined ? {} : { home }),
        ...(mac === undefined ? {} : { mac }),
    });
    const launch = firstOpened(launched(dev ? 'dev' : 'release', words), shell.kept());
    const close = compose(
        starting(shell, launch),
        work,
        chosen(launch, demo, { shell, work, ...(unplaced === undefined ? {} : { unplaced }) }),
    ).open(globalThis.document);
    return async () => {
        close();
        await work.settled();
    };
}
