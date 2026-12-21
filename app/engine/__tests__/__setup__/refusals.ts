import { needed } from '@spwn/core/kernel/confirmation/confirmation';
import { badMachinefile } from '@spwn/core/machine/machine/contract/modes';
import { unseen } from '@spwn/core/machine/machinefile/contract/modes';
import { fileURLToPath } from 'node:url';

// value: the codes behind desktop confirmations and the legacy Journal.
export const refusalsFile = fileURLToPath(
    new URL(
        '../../../desktop/src/infrastructure/outbound/engine/fleet/refusals.generated.json',
        import.meta.url,
    ),
);

export function emitRefusals(): string {
    return `${JSON.stringify({ badMachinefile: badMachinefile.code, needed: needed.code, unseen: unseen.code }, null, 4)}\n`;
}
