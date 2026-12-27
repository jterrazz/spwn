import type { FailureError } from '../../../../../kernel/failure/failure.ts';
import { full } from '../../../../hypervisor/contract/modes.ts';
import { twoMacs } from '../../../contract/modes.ts';
import { is } from './said.ts';

// invariant: read from the guest's own run alone: the guests of another app or account are never counted or named.
export function refused(name: string, error: unknown): FailureError | undefined {
    return is(error, full) ? twoMacs.of(`${name}: macOS refused to start it`) : undefined;
}
