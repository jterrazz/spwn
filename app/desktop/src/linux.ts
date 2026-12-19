import { working } from './application/gateway/work.ts';
import { desktopOn, failed } from './composition/compose.ts';
import type { Desktop } from './composition/compose.ts';
import { launched } from './composition/launch.ts';
import { linuxShell } from './infrastructure/outbound/shell/linux.ts';

/**
 * The desktop app on Linux: an outline, the same composition with a shell that does nothing yet, in the name of the
 * `app` its channel's build hands it, launched as a release.
 */
export function desktop(app: string): Desktop {
    return desktopOn(linuxShell(app), working(failed), launched('release', []));
}
