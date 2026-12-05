import { compose } from './composition/compose.ts';
import { shell } from './infrastructure/outbound/shell/macos.ts';

/** The desktop app on macOS, its window opened in the page that loads it. */
export const desktop = compose(shell);

desktop.open(globalThis.document);
