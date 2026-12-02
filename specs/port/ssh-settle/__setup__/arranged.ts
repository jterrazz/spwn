import { guest, guestMarker } from '@spwn/specs/systems/shim';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { worldOf } from './world.ts';
import type { World } from './world.ts';

// value: where `make port-ssh` writes the world the proofs read, and removes it when the run ends.
export const worldFile = join(
    resolve(import.meta.dir, '../../../../.artifacts/port/ssh-settle'),
    'world.json',
);

export const refusal = `the proofs of the ssh transport run only in a throwaway guest whose ${guestMarker} says so: run them on tmp-bench3, tmp-bench4 or tmp-desktop1-build, by make port-ssh`;

export const onGuest = (): boolean => guest(guestMarker);

// invariant: the proofs of the link's ssh transport run in a marked throwaway guest alone, since they open a real
// sshd, a container, and the owner's `/usr/bin/ssh`, by `make port-ssh`, which writes the world they read.
export const arranged = (): World => {
    if (!onGuest()) {
        throw new Error(refusal);
    }
    return worldOf(readFileSync(worldFile, 'utf8'));
};
