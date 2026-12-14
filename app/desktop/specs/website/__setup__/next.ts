import { windowTimer } from '../../../src/infrastructure/outbound/engine/tauri.ts';
import { fixtureFleet } from '../../../src/infrastructure/outbound/fixture/fleet.ts';
import { desktop } from '../../../src/composition/macos.ts';

// invariant: the entry of a build of development, loaded in place of `src/macos.ts` by `vite build --mode next`:
// invariant: the same desktop, handed the fixture.
void desktop((variant) => fixtureFleet({ timer: windowTimer, variant }));
