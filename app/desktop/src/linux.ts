import { working } from './application/gateway/work.ts';
import { compose, failed } from './composition/compose.ts';
import { shell } from './infrastructure/outbound/shell/linux.ts';

/** The desktop app on Linux: an outline, the same composition with a shell that does nothing yet. */
export const desktop = compose(shell, working(failed));
