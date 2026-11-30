import type { Shell } from '../../../application/gateway/shell.ts';

/** The shell of Linux: an outline, since nothing ships a Linux desktop; it keeps nothing. */
export const shell: Shell = {
    allow: () => undefined,
    drawn: () => undefined,
    keep: () => undefined,
    kept: () => undefined,
    system: 'linux',
};
