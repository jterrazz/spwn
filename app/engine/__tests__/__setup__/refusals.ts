import { readTimeout } from '@spwn/core/engine/engine/contract';
import { needed } from '@spwn/core/kernel/confirmation/confirmation';
import { badMachinefile } from '@spwn/core/machine/machine/contract/modes';
import { unseen } from '@spwn/core/machine/machinefile/contract/modes';
import { listDownloading } from '@spwn/core/machine/plugin/contract/modes';
import { fileURLToPath } from 'node:url';

// value: the codes behind desktop confirmations, slow reads and the legacy Journal.
export const refusalsFile = fileURLToPath(
    new URL(
        '../../../desktop/src/infrastructure/outbound/engine/fleet/refusals.generated.json',
        import.meta.url,
    ),
);

export function emitRefusals(): string {
    const codes = {
        badMachinefile: badMachinefile.code,
        listDownloading: listDownloading.code,
        needed: needed.code,
        readTimeout: readTimeout.code,
        unseen: unseen.code,
    };
    return `${JSON.stringify(codes, null, 4)}\n`;
}
