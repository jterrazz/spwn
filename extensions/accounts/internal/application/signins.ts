import { entriesOf, noted, thisMac, writesUnknown } from '@spwn/core/extension';
import type { Context, Finding, Machine, Step } from '@spwn/core/extension';

import { kind, provider } from '../../contract/provider.ts';
import {
    alreadySignedIn,
    machineFailed,
    needsTerminal,
    noProvider,
    notSignedIn,
} from '../../contract/signins.ts';
import {
    expired as expiredState,
    isOut,
    read as readState,
    signedIn,
    signedOut,
    unread,
    unreadWhy,
    unsaid,
} from '../domain/signin.ts';
import type { Mark, State } from '../domain/signin.ts';
import { unanswered } from './unanswered.ts';

async function providersOf(context: Context, machine: Machine) {
    return await entriesOf(provider, context, machine, kind);
}

type Provider = Awaited<ReturnType<typeof providersOf>>[number];

type Reading = {
    readonly provider: Provider;
    readonly state: State;
    readonly who: string;
    readonly why: string;
};

function markOf(declared: { readonly exit: number; readonly says?: string | undefined }): Mark {
    return { exit: declared.exit, says: declared.says ?? '' };
}

// invariant: a sign-in held at a terminal is offered on a machine Spwn runs alone, so its program is never started on
// This Mac, by a list, a check or an apply.
async function declaredOn(context: Context, machine: Machine): Promise<readonly Provider[]> {
    try {
        return await providersOf(context, machine);
    } catch (error) {
        throw machineFailed.because(machine.name(), error);
    }
}

function offers(machine: Machine, one: Provider): boolean {
    return one.terminal !== true || machine.guest();
}

async function offeredOn(context: Context, machine: Machine): Promise<readonly Provider[]> {
    const providers = await declaredOn(context, machine);
    return providers.filter((one) => offers(machine, one));
}

async function readOne(context: Context, machine: Machine, one: Provider): Promise<Reading> {
    let ran;
    try {
        ran = await machine.run(context, ...one.who);
    } catch (error) {
        throw unanswered(machine, error);
    }
    const inside = one['signed-in'];
    const [state, who] = unsaid(
        ran.exit,
        ran.output,
        inside === undefined ? undefined : markOf(inside),
    )
        ? [unread, '']
        : readState(
              ran.exit,
              ran.exit === 0 ? ran.output : `${ran.output}\n${ran.errors ?? ''}`,
              markOf(one['signed-out']),
              one.expired === undefined ? undefined : markOf(one.expired),
          );
    const why = state === unread ? unreadWhy(one.who, ran.exit) : '';
    return { provider: one, state, who, why };
}

async function read(
    context: Context,
    machine: Machine,
    providers: readonly Provider[],
): Promise<readonly Reading[]> {
    const readings: Reading[] = [];
    for (const one of providers) {
        readings.push(await readOne(context, machine, one));
    }
    return readings;
}

async function named(context: Context, machine: Machine, name: string): Promise<Provider> {
    const providers = await declaredOn(context, machine);
    const found = providers.find((one) => one.name === name);
    if (found === undefined) {
        throw noProvider.of(name);
    }
    if (!offers(machine, found)) {
        throw noProvider.of(`${name}, which is offered on a machine Spwn runs alone`);
    }
    return found;
}

async function offered(context: Context, machine: Machine, name: string): Promise<Reading> {
    return await readOne(context, machine, await named(context, machine, name));
}

async function run(
    context: Context,
    machine: Machine,
    command: readonly string[],
): Promise<string> {
    let ran;
    try {
        ran = await machine.run(context, ...command);
    } catch (error) {
        throw unanswered(machine, error);
    }
    if (ran.exit !== 0) {
        throw machineFailed.of(
            `${machine.name()}: \`${command.join(' ')}\` answered exit ${String(ran.exit)}`,
        );
    }
    return ran.output.trim();
}

export async function list(
    context: Context,
    machine: Machine,
    input: { readonly service: null | string },
): Promise<{
    machine: string;
    signins: {
        provider: string;
        label: string;
        state: string;
        who: string;
        why?: string;
        terminal?: boolean;
    }[];
    at: string;
}> {
    const at = machine.now();
    const providers =
        input.service === null
            ? await offeredOn(context, machine)
            : [await named(context, machine, input.service)];
    const readings = await read(context, machine, providers);
    return {
        machine: machine.name(),
        signins: readings.map((one) => ({
            provider: one.provider.name,
            label: one.provider.label,
            state: one.state,
            who: one.who,
            ...(one.state === unread ? { why: one.why } : {}),
            ...(one.provider.terminal === true && isOut(one.state) ? { terminal: true } : {}),
        })),
        at,
    };
}

type Started = {
    machine: string;
    provider: string;
    code: string;
    label?: string;
    session?: readonly string[];
};

// invariant: a sign-in held at a terminal runs nothing here: with a person there it answers the words its entry
// declares, which the command line opens on the machine, and with none it is refused before the machine is asked
// anything. Nothing the service will ask or print passes through this call, so none of it can be kept, and the journal
// says the sign-in was asked for, never that it opened, which only the terminal knows, nor that it succeeded.
export async function signIn(
    context: Context,
    machine: Machine,
    input: { readonly attended: string; readonly service: string },
): Promise<Started> {
    const wanted = await named(context, machine, input.service);
    const terminal = wanted.terminal === true;
    if (terminal && input.attended !== 'true') {
        throw needsTerminal.of(wanted.name);
    }
    const found = await readOne(context, machine, wanted);
    if (found.state === signedIn) {
        throw alreadySignedIn.of(found.who === '' ? wanted.name : `${wanted.name} as ${found.who}`);
    }
    if (terminal) {
        if (found.state === unread) {
            throw machineFailed.of(`${machine.name()}: ${found.why}`);
        }
        noted(context, `sign-in to ${wanted.name} asked for on ${machine.name()}`);
        return {
            machine: machine.name(),
            provider: wanted.name,
            code: '',
            label: wanted.label,
            session: wanted['sign-in'],
        };
    }
    const printed = await run(context, machine, wanted['sign-in']);
    return { machine: machine.name(), provider: wanted.name, code: printed };
}

// value: the sign-in a sign-out takes away, read and refused alike by the sign-out and by its plan.
async function leaving(context: Context, machine: Machine, name: string): Promise<Reading> {
    const found = await offered(context, machine, name);
    if (found.state === signedOut) {
        throw notSignedIn.of(found.provider.name);
    }
    return found;
}

// invariant: a sign-out foretold says whose sign-in goes when the provider's tool said it, and never claims to know
// what that tool deletes: it alone chooses where its credentials are.
export async function signingOut(
    context: Context,
    machine: Machine,
    input: { readonly service: string },
): Promise<{ steps: readonly string[]; writes: readonly string[] }> {
    const { provider: one, who } = await leaving(context, machine, input.service);
    const whose = who === '' ? '' : ` as ${who}`;
    return {
        steps: [
            `Sign ${machine.name()} out of ${one.label}${whose}, by \`${one['sign-out'].join(' ')}\``,
            `Which files or keychain items go is not known: ${one['sign-out'][0] ?? one.name} keeps its credentials where it chooses`,
        ],
        writes: [],
    };
}

export async function signOut(
    context: Context,
    machine: Machine,
    input: { readonly service: string },
): Promise<{ machine: string; provider: string }> {
    const found = await leaving(context, machine, input.service);
    await run(context, machine, found.provider['sign-out']);
    return { machine: machine.name(), provider: found.provider.name };
}

// value: the key `signins` of a Machinefile: the providers a machine should be signed in to. The plan is one step per
// provider it is not signed in to; the core runs them. A sign-in held at a terminal is no step: an apply, by night among
// them, has nobody to answer it.
export async function plan(
    context: Context,
    machine: Machine,
    wanted: readonly string[],
): Promise<readonly Step[]> {
    const providers = await offeredOn(context, machine);
    const steps: Step[] = [];
    for (const name of wanted) {
        const one = providers.find((each) => each.name === name);
        if (one === undefined) {
            throw new Error(`no sign-in is offered under the name ${JSON.stringify(name)}`);
        }
        if (one.terminal === true) {
            throw new Error(
                `a person signs in to ${one.label} at a terminal, never an apply: take ${name} out of signins, then run \`accounts sign-in ${name} --on ${machine.name()}\``,
            );
        }
        const found = await readOne(context, machine, one);
        if (found.state !== signedIn) {
            steps.push(
                writesUnknown(
                    `sign ${machine.name()} in to ${found.provider.label}`,
                    found.provider['sign-in'],
                    'the tool signed in to keeps its credentials where it chooses',
                ),
            );
        }
    }
    return steps;
}

// invariant: a program that never says a sign-in expired is not started to look for one.
export async function expired(context: Context, machine: Machine): Promise<readonly Finding[]> {
    const providers = await offeredOn(context, machine);
    const readings = await read(
        context,
        machine,
        providers.filter((one) => one.expired !== undefined),
    );
    const target = machine.name() === thisMac ? `'${thisMac}'` : machine.name();
    return readings
        .filter((one) => one.state === expiredState)
        .map((one) => ({
            repair: `run \`accounts sign-in ${one.provider.name} --on ${target}\``,
            says: `the sign-in to ${one.provider.label} has expired`,
        }));
}
