import { createHash } from 'node:crypto';

import type { Done } from '../../contract/documents.ts';
import { planChanged } from '../../contract/modes.ts';

// invariant: the digest names one plan: the first 8 bytes of the SHA-256 of the machine and every step in its order,
// each as an answer says it, written as JSON, so two plans that differ in any word, a version among them, in a step
// as root or in a file written never share it.
export function digestOf(machine: string, steps: readonly Done[]): string {
    return createHash('sha256')
        .update(JSON.stringify([machine, steps]))
        .digest('hex')
        .slice(0, 16);
}

// invariant: an install handed the digest of a plan runs that plan or nothing: a digest that no longer names the plan
// it reads now is refused before root is asked and before any step runs (plan amendments 108 (c), 139 (Q2), 150 (a)).
// One handed none carries the plan it reads, as the command line's install does.
export function seenOf(seen: null | string, machine: string, steps: readonly Done[]): void {
    if (seen !== null && seen !== digestOf(machine, steps)) {
        throw planChanged.of(seen);
    }
}
