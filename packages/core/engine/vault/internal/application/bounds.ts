import type { Context } from '../../../../kernel/confirmation/context.ts';
import { namesSecret, recordSecret } from '../../../../kernel/confirmation/context.ts';
import { askedElsewhere, presentedBy } from '../../../device/contract/presented.ts';
import { far } from '../../contract/modes.ts';

// invariant: the vault answers this Mac alone. Each call refuses a caller of the link by itself, before the book, the
// keychain or the owner is reached, whatever list of calls the link holds.
export function local(context: Context, subject: string): void {
    if (presentedBy(context) !== undefined || askedElsewhere(context)) {
        throw far.of(subject);
    }
}

// invariant: the act that asks, of this brick or another, is marked as naming a secret, so its line is hidden by what
// it reached, never by its words.
export function here(context: Context, subject: string): void {
    local(context, subject);
    namesSecret(context);
}

// invariant: told only names the vault knows: any other word may be a value typed in the wrong place.
export function noted(context: Context, call: string, secret: string, machine?: string): void {
    recordSecret(context, call, { machine, secret });
}
