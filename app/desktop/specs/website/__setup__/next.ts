import { desktop } from '../../../src/composition/macos.ts';
import { demoed } from './demoed.ts';

// invariant: the entry of a build of development, loaded in place of `src/macos.ts` by `vite build --mode next`:
// invariant: the same desktop, handed the demo.
void desktop(demoed);
