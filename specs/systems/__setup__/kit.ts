import { kitAttestation } from './attested.ts';
import * as bare from './systems.ts';

export { grounds, kitFolder, models, type System } from './systems.ts';

// value: the systems a proof boots, their answers held to what the kit's real runs attested.

export function ubuntu(): bare.System {
    return bare.ubuntu().attestedBy(kitAttestation());
}

export function macOS(): bare.System {
    return bare.macOS().attestedBy(kitAttestation());
}

export function all(): bare.System[] {
    return [ubuntu(), macOS()];
}

export function named(system: string): bare.System | undefined {
    return all().find((found) => found.name === system);
}
