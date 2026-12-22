import { readTimeout } from '@spwn/core/engine/engine/contract';
import { needed } from '@spwn/core/kernel/confirmation/confirmation';
import { noRoom } from '@spwn/core/machine/image/contract/modes';
import { badMachinefile, interrupted } from '@spwn/core/machine/machine/contract/modes';
import { unseen } from '@spwn/core/machine/machinefile/contract/modes';
import { fileURLToPath } from 'node:url';

// value: the codes behind desktop confirmations, slow reads, the legacy Journal and the refusals an act leads out of.
export const refusalsFile = fileURLToPath(
    new URL(
        '../../../desktop/src/infrastructure/outbound/engine/fleet/refusals.generated.json',
        import.meta.url,
    ),
);

export function emitRefusals(): string {
    const codes = {
        badMachinefile: badMachinefile.code,
        interrupted: interrupted.code,
        needed: needed.code,
        noRoom: noRoom.code,
        readTimeout: readTimeout.code,
        unseen: unseen.code,
    };
    return `${JSON.stringify(codes, null, 4)}\n`;
}
