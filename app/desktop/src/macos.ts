import { compose } from './composition/compose.ts';
import { shell } from './infrastructure/outbound/shell/macos.ts';

/** The desktop app on macOS. */
export const desktop = compose(shell);
