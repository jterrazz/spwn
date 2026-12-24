import { guest, guestMarker } from '@spwn/test/bin';
import { defineSeed, settled } from '@spwn/test/double';
import type { Seed } from '@spwn/test/double';
import type { KernelSystem } from '@spwn/test/kernel';
import { specification } from '@spwn/test/specification';
import { macos, ubuntu } from '@spwn/test/systems';

import { homeOf, user } from './__setup__/account.ts';

export type { EmulatedKernel, Machine } from '@spwn/test/double';
export { processBranches } from '@spwn/test/cases';
export { caseVerbs, kernelCases, refusedName } from '@spwn/test/kernel';

// value: the ground of the machine of a system a case is held to: its list of users holding the case's account.
function groundOf(system: KernelSystem): Seed {
    const home = homeOf(system);
    return defineSeed({
        states: {
            accounts: {
                home,
                uid: user.uid,
                users: [{ home, name: user.name, shell: '/bin/sh', uid: user.uid }],
            },
        },
    });
}

// invariant: both services are emulated machines, composed fresh by each chain from its system and the case account's
// ground and settled at the chain's end, so nothing outlives a chain and no suite-wide cleanup is owed. The `specs`
// member's tree holds no `specs/` segment for the toolchain to read this file as a test file by, so a global
// `afterAll` here would be refused as an unimported one.
export const { integration } = specification.integration({
    services: {
        darwin: macos.compose({ ground: [groundOf('darwin')] }),
        linux: ubuntu.compose({ ground: [groundOf('linux')] }),
    },
});

// value: whether this host says it is a marked throwaway guest, in the words the kit's `guest` reads.
export function onMarkedGuest(): boolean {
    return guest(guestMarker);
}

// value: what the settling of the proofs throws when a refusal of the emulated system was never read, or the message
// of its absence: the settle is run here, which reads the refusals it names.
export function settlement(): string {
    try {
        settled();
    } catch (error) {
        return error instanceof Error ? error.message : 'no error';
    }
    return 'nothing refused';
}
