import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { silent } from '../../../../kernel/failure/mode.ts';
import { keyRefused } from '../../contract/modes.ts';

// value: whether a failure says the machine answered nothing: its agent is silent, or it is stopped.
function unanswered({ mode }: FailureError): boolean {
    return mode.code === silent.code || mode.resting === 'stopped';
}

// value: why a key could not be planned: the machine that answered nothing, said as itself wherever it stands among the
// causes, for no correction of the file repairs it; or else the refusal of the key's owner, `machinefile.key-refused`.
export function unplanned(key: string, error: unknown): FailureError {
    let failure = held(error);
    for (; failure !== undefined; failure = held(failure.unwrap())) {
        if (unanswered(failure)) {
            return failure;
        }
    }
    return keyRefused.because(key, error);
}
