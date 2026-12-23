import { listDownloading } from '@spwn/core';
import { readTimeout } from '@spwn/core/engine/engine/contract';
import { unknown } from '@spwn/core/kernel/call/call';
import { needed } from '@spwn/core/kernel/confirmation/confirmation';
import type { Doubt } from '@spwn/core/machine/image/contract/documents';
import { noRoom, unproved } from '@spwn/core/machine/image/contract/modes';
import { badMachinefile, interrupted } from '@spwn/core/machine/machine/contract/modes';
import { unseen } from '@spwn/core/machine/machinefile/contract/modes';
import { notLeft } from '@spwn/extensions/storage/contract/storage';
import { fileURLToPath } from 'node:url';

// value: the codes behind desktop confirmations, slow reads, the legacy Journal and the refusals an act leads out of.
export const refusalsFile = fileURLToPath(
    new URL(
        '../../../desktop/src/infrastructure/outbound/engine/fleet/refusals.generated.json',
        import.meta.url,
    ),
);

// value: every word `images.list` says a doubt in, which the compiler holds to the contract's own type.
const doubts: Readonly<Record<Doubt, true>> = { unkept: true, unread: true };

export function emitRefusals(): string {
    const codes = {
        badMachinefile: badMachinefile.code,
        doubts,
        interrupted: interrupted.code,
        listDownloading: listDownloading.code,
        needed: needed.code,
        noRoom: noRoom.code,
        notLeft: notLeft.code,
        readTimeout: readTimeout.code,
        unknownCall: unknown.code,
        unproved: unproved.code,
        unseen: unseen.code,
    };
    return `${JSON.stringify(codes, null, 4)}\n`;
}
