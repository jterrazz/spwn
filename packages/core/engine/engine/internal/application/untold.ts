import { badInput } from '../../../../kernel/call/call.ts';
import type { Meta } from '../../../../kernel/call/call.ts';
import { spelledOf } from '../../../../kernel/call/spelled.ts';
import { nameNeeded, needed, wordNeeded } from '../../../../kernel/confirmation/confirmation.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { cancelledOperation, unknownOperation } from '../../contract/operations.ts';
import { gateModes, macOnly, untoldFailure } from '../../contract/scoped.ts';
import { busy, interrupted } from '../../contract/status.ts';

// value: the failures of any call, whose declared words say nothing of this Mac.
const plain: readonly Mode[] = [
    badInput,
    busy,
    cancelledOperation,
    interrupted,
    needed,
    unknownOperation,
];

function codeIn(modes: readonly Mode[], code: string): Mode | undefined {
    return modes.find((one) => one.code === code);
}

// invariant: the subject and the cause of a failure may hold a path, an address or the name of the Mac, and a mode may
// be worded as it is thrown. A machine reads the words its declaration wrote, about what it typed itself, and the whole
// failure is a line of the Mac's log.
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
    if (codeIn([nameNeeded, wordNeeded], code) !== undefined) {
        return macOnly.of(said);
    }
    const names = typeof meta.scope === 'object' ? meta.scope.on(raw) : [];
    const declared = codeIn(plain, code) ?? codeIn(meta.errors, code);
    return (declared ?? untoldFailure).of([said, ...names].join(' '));
}
