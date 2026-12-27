import { desktop } from '../../../src/composition/macos.ts';
import { windowTimer } from '../../../src/infrastructure/outbound/engine/tauri.ts';
import { fixtureFleet } from '../../../src/infrastructure/outbound/fixture/fleet.ts';

// invariant: the entry of a build of development, loaded in place of `src/macos.ts` by `vite build --mode demo`:
// invariant: the same desktop, handed the fixture.
void desktop((variant) => fixtureFleet({ timer: windowTimer, variant }));
