import type { Context } from '../../../../kernel/confirmation/context.ts';
import { recordSecret } from '../../../../kernel/confirmation/context.ts';
import { presentedBy } from '../../../device/contract/presented.ts';
import { far } from '../../contract/modes.ts';

// invariant: the vault answers this Mac alone. Each call refuses a caller of the link by itself, before the book, the
// keychain or the owner is reached, whatever list of calls the link holds.
export function here(context: Context, subject: string): void {
    if (presentedBy(context) !== undefined) {
        throw far.of(subject);
    }
}

// invariant: told only names the vault knows: any other word may be a value typed in the wrong place.
export function noted(context: Context, call: string, secret: string, machine?: string): void {
    recordSecret(context, call, { machine, secret });
}
