import { working } from '../application/gateway/work.ts';
import { asked, macosShell, measured } from '../infrastructure/outbound/shell/macos.ts';
import { windowVisibility } from '../infrastructure/outbound/shell/visibility.ts';
import { desktopOn, failed } from './compose.ts';
import type { Fixture } from './compose.ts';
import { launched } from './launch.ts';

/**
 * The desktop app on macOS, for the launch its process says, over the `fixture` its entry hands in, if any; what it
 * begins with no code to await it is kept in the one work it holds, a failure said in the log, and its close waits
 * for every work begun.
 */
export async function desktop(fixture: Fixture | undefined): Promise<() => Promise<void>> {
    const { app, dev, home, unplaced, version, words } = await asked();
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
        ...(version === undefined ? {} : { version }),
    });
    const launch = launched(dev ? 'dev' : 'release', words);
    // invariant: the page drawn in the native window fills it edge to edge: the window is macOS's own, so the page
    // invariant: draws no frame, no edge and no lights of its own; a page shown in a browser keeps the demo's frame.
    globalThis.document.documentElement.classList.add('window-native');
    const visibility = await windowVisibility(globalThis.document, work);
    const close = desktopOn(shell, work, launch, {
        timer: visibility.timer,
        visibility,
        ...(fixture === undefined ? {} : { fixture }),
        ...(unplaced === undefined ? {} : { unplaced }),
    }).open(globalThis.document);
    return async () => {
        close();
        visibility.close();
        await work.settled();
    };
}
