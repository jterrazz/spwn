import { marked, noted, unchanged } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { notSignedIn } from '../../contract/signins.ts';
import { signedOut, unread } from '../domain/signin.ts';
import { offered, run } from './signins.ts';
import type { Reading } from './signins.ts';

// value: the sign-in a sign-out takes away, read and refused alike by the sign-out and by its plan.
async function leaving(context: Context, machine: Machine, name: string): Promise<Reading> {
    const found = await offered(context, machine, name);
    if (found.state === signedOut) {
        throw notSignedIn.of(found.provider.name);
    }
    return found;
}

// value: what a sign-out would do, and the mark of the sign-in it was read from.
type Plan = {
    readonly seen?: string;
    readonly steps: readonly string[];
    readonly writes: readonly string[];
};

// value: the mark of the sign-in a sign-out takes away: the machine, the service, how it signs out and whose it is; none
// when whether anybody is signed in could not be read.
function accountOf(machine: Machine, { provider: one, state, who }: Reading): string {
    return state === unread
        ? ''
        : marked([machine.name(), one.name, state, who, ...one['sign-out']]);
}

// invariant: a sign-out foretold says whose sign-in goes when the provider's tool said it, and never claims to know
// what that tool deletes: it alone chooses where its credentials are.
export async function signingOut(
    context: Context,
    machine: Machine,
    input: { readonly service: string },
): Promise<Plan> {
    const found = await leaving(context, machine, input.service);
    const { provider: one, who } = found;
    const seen = accountOf(machine, found);
    const whose = who === '' ? '' : ` as ${who}`;
    return {
        ...(seen === '' ? {} : { seen }),
        steps: [
            `Sign ${machine.name()} out of ${one.label}${whose}, by \`${one['sign-out'].join(' ')}\``,
            `Which files or keychain items go is not known: ${one['sign-out'][0] ?? one.name} keeps its credentials where it chooses`,
        ],
        writes: [],
    };
}

// invariant: the yes signs out the account its question showed: another one signed in since is asked again.
export async function signOut(
    context: Context,
    machine: Machine,
    input: { readonly service: string },
): Promise<{ machine: string; provider: string }> {
    const found = await leaving(context, machine, input.service);
    noted(context, `sign-out of ${found.provider.label}`);
    const whose = found.who === '' ? '' : `, signed in as ${found.who} now`;
    unchanged(
        context,
        `${found.provider.label} on ${machine.name()}${whose}`,
        accountOf(machine, found),
    );
    await run(context, machine, found.provider['sign-out']);
    return { machine: machine.name(), provider: found.provider.name };
}
