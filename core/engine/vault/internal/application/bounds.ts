import type { Context } from '../../../../kernel/confirmation/context.ts';
import { managerOutput, recordTarget } from '../../../../kernel/confirmation/context.ts';
import { presentedBy } from '../../../device/contract/presented.ts';
import { far } from '../../contract/modes.ts';

// invariant: the vault answers this Mac alone. Each call refuses a caller of the link by itself, before the book, the
// keychain or the owner is reached, whatever list of calls the link holds.
export function here(context: Context, subject: string): void {
    if (presentedBy(context) !== undefined) {
        throw far.of(subject);
    }
}

// invariant: the journal is told a secret by its name, and the machine by its own, once the vault knows both: a word it
// does not know may be a value typed in the wrong place, so it is never repeated. No value is handed here, nor its size.
export function noted(context: Context, call: string, secret: string, machine?: string): void {
    managerOutput(context, { output: secret });
    if (machine !== undefined) {
        recordTarget(context, call, machine);
    }
}
