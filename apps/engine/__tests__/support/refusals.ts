import { cleanupLeft, listDownloading, noSuchPackage, notOurs, stepFailed } from '@spwn/core';
import { changed as deviceChanged } from '@spwn/core/engine/device/contract/modes';
import { interrupted as closedOver, readTimeout } from '@spwn/core/engine/engine/contract';
import { notHere } from '@spwn/core/engine/engine/contract/facts';
import {
    cancelledMidway,
    cancelledOperation,
    cancelledRunning,
} from '@spwn/core/engine/engine/contract/operations';
import {
    holdsSecret,
    macOnly,
    notItsOwn,
    onItself,
    reachesHigher,
    scopeMissing,
    shielded,
} from '@spwn/core/engine/engine/contract/scoped';
import { unknown } from '@spwn/core/kernel/call/call';
import { mismatch, needed } from '@spwn/core/kernel/confirmation/confirmation';
import { changed } from '@spwn/core/kernel/confirmation/known';
import type { Doubt } from '@spwn/core/machine/image/contract/documents';
import { buildLeft, noRoom, unproved } from '@spwn/core/machine/image/contract/modes';
import { unproved as doubtful, strange } from '@spwn/core/machine/machine/contract/guests';
import { badMachinefile, interrupted } from '@spwn/core/machine/machine/contract/modes';
import { overMac } from '@spwn/core/machine/machine/contract/room';
import { planChanged, unseen } from '@spwn/core/machine/machinefile/contract/modes';
import {
    machineOff as accountsOff,
    codeExpired,
    notEnded,
    signInCancelled,
} from '@spwn/extensions/accounts/contract/signins';
import { machineOff as automationsOff } from '@spwn/extensions/automations/contract/automations';
import { machineOff as portsOff } from '@spwn/extensions/ports/contract/ports';
import { notLeft, machineOff as storageOff } from '@spwn/extensions/storage/contract/storage';
import {
    folderRefused,
    taken as folderTaken,
    unkept as folderUnkept,
    badName as folderUnwritable,
    unwritten,
} from '@spwn/primitives/library';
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
        buildLeft: buildLeft.code,
        cancelled: cancelledRunning.code,
        cancelledMidway: cancelledMidway.code,
        cancelledQueued: cancelledOperation.code,
        changed: changed.code,
        closedOver: closedOver.code,
        codeExpired: codeExpired.code,
        deviceChanged: deviceChanged.code,
        doubtful: doubtful.code,
        doubts,
        elsewhere: notHere.code,
        folderRefused: folderRefused.code,
        folderTaken: folderTaken.code,
        folderUnkept: folderUnkept.code,
        folderUnwritable: folderUnwritable.code,
        holdsSecret: holdsSecret.code,
        interrupted: interrupted.code,
        left: cleanupLeft.code,
        notEnded: notEnded.code,
        signInCancelled: signInCancelled.code,
        leftStrange: notOurs.code,
        listDownloading: listDownloading.code,
        macOnly: macOnly.code,
        mismatch: mismatch.code,
        needed: needed.code,
        noRoom: noRoom.code,
        noSuchPackage: noSuchPackage.code,
        notLeft: notLeft.code,
        notItsOwn: notItsOwn.code,
        onItself: onItself.code,
        overMac: overMac.code,
        planChanged: planChanged.code,
        reachesHigher: reachesHigher.code,
        readTimeout: readTimeout.code,
        scopeMissing: scopeMissing.code,
        shielded: shielded.code,
        stepFailed: stepFailed.code,
        stopped: [accountsOff, automationsOff, portsOff, storageOff].map((one) => one.code),
        strange: strange.code,
        unknownCall: unknown.code,
        unproved: unproved.code,
        unseen: unseen.code,
        unwritten: Object.fromEntries(
            Object.entries(unwritten).map(([name, { code, when }]) => [name, { code, when }]),
        ),
    };
    return `${JSON.stringify(codes, null, 4)}\n`;
}
