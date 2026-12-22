import { thisMac } from '../../extension/machine.ts';
import { field } from '../../kernel/call/call.ts';
import type { Meta } from '../../kernel/call/call.ts';
import { namesLeftOut } from '../../kernel/command/usage.ts';
import { mismatch, named } from '../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../kernel/confirmation/context.ts';

// value: the name This Mac has, as its first run gave it; found false when none was given.
export type Here = (context: Context) => Promise<readonly [name: string, found: boolean]>;

// invariant: a name typed again for a call on This Mac gives the word when it is the name This Mac's first run gave it,
// or This Mac, the name `machines list` shows it by, whether a first run named it or not (E2E-FIX-A #12); any other name
// is refused before the machine is opened, and the refusal names the word it waited for.
export async function namedHere(
    context: Context,
    here: Here | undefined,
    typed: string,
): Promise<Context> {
    const [given, held] = (await here?.(context)) ?? ['', false];
    const name = held ? given : thisMac;
    if (typed !== name && typed !== thisMac) {
        throw mismatch.of(`${typed}, where the command acts on ${name}`);
    }
    return named(context, typed);
}

// value: whether a name is the one This Mac's first run gave it.
export async function thisMacNamed(
    context: Context,
    here: Here | undefined,
    written: string,
): Promise<boolean> {
    const [given, found] = here === undefined ? ['', false] : await here(context);
    return found && given === written;
}

// value: whether an input asks the machine's name typed: by the switch of the call that erases, or by a name of its own
// the call may leave out, left out.
export function asksMachine(own: Meta, raw: string): boolean {
    const erases = own.erases !== '' && field(raw, own.erases) === 'true';
    return erases || (namesLeftOut(own) && field(raw, own.names) === '');
}
