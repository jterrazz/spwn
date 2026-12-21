import type { Context } from '../../../../kernel/confirmation/context.ts';
import { isCreation } from '../../../../kernel/record/forgotten.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import { presentedBy } from '../../../device/contract/presented.ts';
import {
    benchDenied,
    far,
    noPresence,
    notGranted,
    presenceRefused,
    unknownMachine,
} from '../../contract/modes.ts';
import type { GrantInput } from '../../contract/vault.ts';
import type { Book } from '../domain/book.ts';
import { accepted, declined } from './gateway/gateway.ts';
import type { Clock, Presence } from './gateway/gateway.ts';
import type { Items } from './items.ts';

export type Target = {
    readonly consumer: string;
    readonly creation: string;
    readonly expires: number;
    readonly throwaway: boolean;
};

export type Start = {
    readonly consumer: string;
    readonly creation: string;
    readonly machine: string;
    readonly name: string;
    readonly started: boolean;
};

export type Access = {
    readonly target: (
        context: Context,
        machine: string,
        name: string,
    ) => Promise<Target | undefined>;
    readonly github: (context: Context, request: Start, value: Value) => Promise<void>;
};

type Given = {
    readonly access?: Access | undefined;
    readonly clock: Clock;
    readonly denied?: ((context: Context, machine: string) => Promise<boolean>) | undefined;
    readonly machines: ((context: Context) => Promise<readonly string[]>) | undefined;
    readonly presence: Presence;
    readonly keychain: { readonly requiresTarget?: boolean };
};

export async function local(given: Given, context: Context, machine: string): Promise<void> {
    let names: readonly string[] | undefined;
    try {
        names = await given.machines?.(context);
    } catch {
        throw unknownMachine.of(machine);
    }
    if (names?.includes(machine) !== true) {
        throw unknownMachine.of(machine);
    }
    if ((await given.denied?.(context, machine)) === true) {
        throw benchDenied.of(machine);
    }
}

function live(clock: Clock, expires: number): boolean {
    return (
        Number.isSafeInteger(expires) &&
        expires <= 8_640_000_000_000_000 &&
        clock.now().getTime() < expires
    );
}

async function current(
    given: Given,
    context: Context,
    input: GrantInput,
): Promise<Target | undefined> {
    const { to, secret } = input;
    await local(given, context, to);
    let target: Target | undefined;
    try {
        target = await given.access?.target(context, to, secret);
    } catch {
        return undefined;
    }
    if (target?.throwaway === true) {
        throw benchDenied.of(to);
    }
    if (
        target?.throwaway !== false ||
        target.consumer !== 'github' ||
        !target.creation.startsWith(`${to}@`) ||
        !isCreation(target.creation) ||
        !live(given.clock, target.expires)
    ) {
        return undefined;
    }
    return target;
}

// invariant: the scope is one grant in the same atomic book write. Bare grants cannot authorize a start.
function binding(target: Target): string {
    return `${target.creation}/${target.consumer}/${new Date(target.expires).toISOString()}`;
}

export function recipient(scope: string): string {
    const [creation, consumer, expiry] = scope.split('/');
    return consumer === undefined ? scope : `${consumer} on ${creation} until ${expiry}`;
}

export async function proposed(given: Given, context: Context, input: GrantInput): Promise<string> {
    if (presentedBy(context) !== undefined || context.signal.aborted) {
        throw noPresence.of(input.to);
    }
    if (given.access === undefined && given.keychain.requiresTarget !== true) {
        await local(given, context, input.to);
        return input.to;
    }
    const target = await current(given, context, input);
    if (target === undefined) {
        throw unknownMachine.of(input.to);
    }
    return binding(target);
}

export async function approve(given: Given, context: Context, reason: string): Promise<void> {
    const answer = await given.presence.ask(context, reason);
    if (answer !== accepted || context.signal.aborted) {
        throw answer === declined ? presenceRefused.of(reason) : noPresence.of(reason);
    }
}

export async function checked(
    given: Given,
    context: Context,
    request: Start,
    book: Book,
): Promise<string> {
    const { machine, name } = request;
    if (presentedBy(context) !== undefined) {
        throw far.of(machine);
    }
    if (!request.started || given.access === undefined || context.signal.aborted) {
        throw notGranted.of(name);
    }
    const target = await current(given, context, { to: machine, secret: name });
    if (
        target === undefined ||
        request.creation !== target.creation ||
        request.consumer !== target.consumer
    ) {
        throw notGranted.of(name);
    }
    const scope = binding(target);
    book.grants(name, scope);
    return scope;
}

export async function consume(
    given: Given,
    context: Context,
    request: Start,
    held: { readonly book: Book; readonly items: Items; readonly scope: string },
): Promise<void> {
    const { book, items } = held;
    const { access } = given;
    if (access === undefined) {
        throw notGranted.of(request.name);
    }
    if ((await checked(given, context, request, book)) !== held.scope) {
        throw notGranted.of(request.name);
    }
    const value = await items.open(context, request.name);
    if ((await checked(given, context, request, book)) !== held.scope) {
        throw notGranted.of(request.name);
    }
    try {
        await access.github(context, request, value);
    } catch {
        throw notGranted.of(request.name);
    }
}
