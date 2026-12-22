import { entriesOf, thisMac, writesUnknown } from '@spwn/core/extension';
import type { Context, Finding, Machine, Step } from '@spwn/core/extension';

import { kind, provider } from '../../contract/provider.ts';
import { alreadySignedIn, machineFailed, noProvider, notSignedIn } from '../../contract/signins.ts';
import {
    expired as expiredState,
    read as readState,
    signedIn,
    signedOut,
    unread,
    unreadWhy,
} from '../domain/signin.ts';
import type { Mark, State } from '../domain/signin.ts';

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

async function read(context: Context, machine: Machine): Promise<readonly Reading[]> {
    let providers: readonly Provider[];
    try {
        providers = await providersOf(context, machine);
    } catch (error) {
        throw machineFailed.because(machine.name(), error);
    }
    const readings: Reading[] = [];
    for (const one of providers) {
        let ran;
        try {
            ran = await machine.run(context, ...one.who);
        } catch (error) {
            throw machineFailed.because(machine.name(), error);
        }
        const [state, who] = readState(
            ran.exit,
            ran.exit === 0 ? ran.output : `${ran.output}\n${ran.errors ?? ''}`,
            markOf(one['signed-out']),
            markOf(one.expired),
        );
        const why = state === unread ? unreadWhy(one.who, ran.exit) : '';
        readings.push({ provider: one, state, who, why });
    }
    return readings;
}

function find(readings: readonly Reading[], name: string): Reading | undefined {
    return readings.find((one) => one.provider.name === name);
}

async function offered(context: Context, machine: Machine, name: string): Promise<Reading> {
    const found = find(await read(context, machine), name);
    if (found === undefined) {
        throw noProvider.of(name);
    }
    return found;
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
        throw machineFailed.because(machine.name(), error);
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
): Promise<{
    machine: string;
    signins: { provider: string; label: string; state: string; who: string; why?: string }[];
    at: string;
}> {
    const at = machine.now();
    const readings = await read(context, machine);
    return {
        machine: machine.name(),
        signins: readings.map((one) => ({
            provider: one.provider.name,
            label: one.provider.label,
            state: one.state,
            who: one.who,
            ...(one.state === unread ? { why: one.why } : {}),
        })),
        at,
    };
}

export async function signIn(
    context: Context,
    machine: Machine,
    input: { readonly service: string },
): Promise<{ machine: string; provider: string; code: string }> {
    const found = await offered(context, machine, input.service);
    if (found.state === signedIn) {
        throw alreadySignedIn.of(`${found.provider.name} as ${found.who}`);
    }
    const printed = await run(context, machine, found.provider['sign-in']);
    return { machine: machine.name(), provider: found.provider.name, code: printed };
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
// provider it is not signed in to; the core runs them.
export async function plan(
    context: Context,
    machine: Machine,
    wanted: readonly string[],
): Promise<readonly Step[]> {
    const readings = await read(context, machine);
    const steps: Step[] = [];
    for (const name of wanted) {
        const found = find(readings, name);
        if (found === undefined) {
            throw new Error(`no sign-in is offered under the name ${JSON.stringify(name)}`);
        }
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

export async function expired(context: Context, machine: Machine): Promise<readonly Finding[]> {
    const readings = await read(context, machine);
    const target = machine.name() === thisMac ? `'${thisMac}'` : machine.name();
    return readings
        .filter((one) => one.state === expiredState)
        .map((one) => ({
            repair: `run \`accounts sign-in ${one.provider.name} --on ${target}\``,
            says: `the sign-in to ${one.provider.label} has expired`,
        }));
}
