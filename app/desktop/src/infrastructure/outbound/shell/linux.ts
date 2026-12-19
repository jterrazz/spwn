import type { Shell } from '../../../application/gateway/shell.ts';

/**
 * The shell of Linux: an outline, since nothing ships a Linux desktop; it keeps nothing, and says the `app` its entry
 * is handed.
 */
export function linuxShell(app: string): Shell {
    return {
        allow: () => undefined,
        app,
        drawn: () => undefined,
        keep: () => undefined,
        kept: () => undefined,
        system: 'linux',
    };
}
