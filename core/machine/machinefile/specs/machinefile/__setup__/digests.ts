import { createHash } from 'node:crypto';

import { marshal } from '../../../../../kernel/call/json.ts';
import type { Step as Shown } from '../../../contract/documents.ts';

function digested(
    what: 'plan' | 'update',
    machine: string,
    file: string,
    steps: readonly Shown[],
): string {
    const written = marshal({
        machine,
        file,
        what,
        steps: steps.map((one) => {
            const run = one.run.split(' ');
            if (one.key !== 'admin') {
                return { ...one, run };
            }
            const target =
                run[0] === 'apt-get'
                    ? { files: [`/usr/bin/${run[2] ?? ''}`] }
                    : { unknown: 'apt says no file' };
            return { key: one.key, does: one.does, run, ...target, root: true };
        }),
    });
    return createHash('sha256').update(written).digest('hex').slice(0, 16);
}

// value: the digest of a plan as the brick names it, written again here, each shown command cut at its spaces.
export function digest(machine: string, file: string, ...steps: readonly Shown[]): string {
    return digested('plan', machine, file, steps);
}

// value: the digest of an update, as `digest` writes an apply's: the call is part of the bytes.
export function updateDigest(machine: string, file: string, ...steps: readonly Shown[]): string {
    return digested('update', machine, file, steps);
}
