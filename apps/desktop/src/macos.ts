import { desktop } from './composition/macos.ts';

// invariant: the entry of a release, which hands the desktop no fixture, so its bundle holds none. A build of
// invariant: development loads `specs/website/__setup__/next.ts` in its place.
await desktop(undefined);
