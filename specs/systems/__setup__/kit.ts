import { kitAttestation } from './attested.ts';
import { macOS as bareMacOS, ubuntu as bareUbuntu } from './systems.ts';
import type { System } from './systems.ts';

export { grounds } from './systems.ts';

// value: the systems a proof boots, their answers held to what the kit's real runs attested.

export function ubuntu(): System {
    return bareUbuntu().attestedBy(kitAttestation());
}

export function macOS(): System {
    return bareMacOS().attestedBy(kitAttestation());
}

export function named(system: string): System | undefined {
    return [ubuntu(), macOS()].find((found) => found.name === system);
}
