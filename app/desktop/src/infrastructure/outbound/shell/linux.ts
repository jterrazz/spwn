import type { Shell } from '../../../application/gateway/shell.ts';

/** The shell of Linux: an outline, since nothing ships a Linux desktop. */
export const shell: Shell = { drawn: () => undefined, system: 'linux' };
