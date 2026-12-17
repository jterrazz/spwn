import { needed } from '@spwn/core/kernel/confirmation/confirmation';
import { unseen } from '@spwn/core/machine/machinefile/contract/modes';
import { fileURLToPath } from 'node:url';

// value: the two failures whose subjects the desktop can show for approval.
export const refusalsFile = fileURLToPath(
    new URL(
        '../../../desktop/src/infrastructure/outbound/engine/fleet/refusals.generated.json',
        import.meta.url,
    ),
);

export function emitRefusals(): string {
    return `${JSON.stringify({ needed: needed.code, unseen: unseen.code }, null, 4)}\n`;
}
