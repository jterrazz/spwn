import { badInput } from '../../../../kernel/call/call.ts';
import type { Meta } from '../../../../kernel/call/call.ts';
import type { Scoped } from '../../../../kernel/call/opened.ts';
import { spelledOf } from '../../../../kernel/call/spelled.ts';
import {
    markNeeded,
    nameNeeded,
    needed,
    wordNeeded,
} from '../../../../kernel/confirmation/confirmation.ts';
import { FailureError } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { Restated } from '../../../../kernel/failure/restated.ts';
import { rootRefused } from '../../../system/contract/errors.ts';
import { cancelledOperation, unknownOperation } from '../../contract/operations.ts';
import { gateModes, macOnly, untoldFailure } from '../../contract/scoped.ts';
import { busy, interrupted } from '../../contract/status.ts';

// value: the failures of any call, whose declared words say nothing of this Mac.
const plain: readonly Mode[] = [
    badInput,
    busy,
    cancelledOperation,
    interrupted,
    markNeeded,
    needed,
    unknownOperation,
];

function codeIn(modes: readonly Mode[], code: string): Mode | undefined {
    return modes.find((one) => one.code === code);
}

// value: whether a failure, or a reason in it, is that the call reached what is the owner's: rights of the Mac, or what
// the gate keeps from every machine, met on the way.
function ownersAlone(error: unknown): boolean {
    for (let at: unknown = error; at instanceof Error;) {
        if (
            at instanceof FailureError &&
            codeIn([rootRefused, macOnly], at.mode.code) !== undefined
        ) {
            return true;
        }
        at = at instanceof FailureError ? at.unwrap() : at.cause;
    }
    return false;
}

// invariant: the doctor is the owner's, so no repair sends a machine to it.
const lookedAt = { repair: 'ask the owner to look at it on the Mac' };

// value: a failure the call says whole to a machine, with the repair it has for one.
function explained(scope: Scoped | undefined, code: string): Mode | undefined {
    const found = scope?.explains.find((one) => one.mode.code === code);
    return found?.repair === undefined
        ? found?.mode
        : new Restated(found.mode, { repair: found.repair });
}

// invariant: the subject and the cause of a failure may hold a path, an address or the name of the Mac, and a mode may
// be worded as it is thrown. A machine reads the words its declaration wrote, about what it typed itself, and the whole
// failure is a line of the Mac's log. A failure the call explains to a machine is the one it reads whole.
export function toldTo(
    error: unknown,
    asked: {
        readonly meta: Meta;
        readonly raw: string;
        readonly tell: (meta: Meta, says: string) => void;
    },
): FailureError {
    const { meta, raw, tell } = asked;
    const found = from(error);
    if (gateModes.includes(found.mode)) {
        return found;
    }
    tell(meta, `${meta.name} failed for a machine: ${found.message}`);
    const said = spelledOf(meta.name);
    const { code } = found.mode;
    if (ownersAlone(error) || codeIn([nameNeeded, wordNeeded], code) !== undefined) {
        return macOnly.of(said);
    }
    const scope = typeof meta.scope === 'object' ? meta.scope : undefined;
    const whole = explained(scope, code);
    if (whole !== undefined) {
        return whole.of(found.subject);
    }
    const names = scope?.on(raw) ?? [];
    const declared = codeIn(plain, code) ?? codeIn(meta.errors, code);
    const mode = declared ?? untoldFailure;
    const told = /\bdoctor\b/u.test(mode.repair) ? new Restated(mode, lookedAt) : mode;
    return told.of([said, ...names].join(' '));
}
