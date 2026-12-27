import { entriesOf, noted, pasted, program, progressOf, writesUnknown } from '@spwn/core/extension';
import type { Context, Finding, Machine, Step } from '@spwn/core/extension';

import { kind, provider } from '../../contract/provider.ts';
import type { Provider } from '../../contract/provider.ts';
import {
    alreadySignedIn,
    machineFailed,
    needsTerminal,
    noProvider,
} from '../../contract/signins.ts';
import {
    isOut,
    noProgram,
    read as readState,
    signedIn,
    unread,
    unreadWhy,
} from '../domain/signin.ts';
import type { Mark, State } from '../domain/signin.ts';
import { Asked } from './asked.ts';
import { signedAt } from './asking.ts';
import { briefly, uncancelled } from './briefly.ts';
import { endedBy, unanswered } from './unanswered.ts';

async function providersOf(context: Context, machine: Machine): Promise<readonly Provider[]> {
    return await entriesOf(provider, context, machine, kind);
}

export type Reading = {
    readonly gone: boolean;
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
    const [state, who] = readState(ran.exit, ran, {
        gone: one.expired && markOf(one.expired),
        inside: { ...markOf(inside), account: inside.account === true },
        out: markOf(one['signed-out']),
    });
    const why = state === unread ? unreadWhy(one.who, ran.exit) : '';
    return { gone: ran.exit === noProgram, provider: one, state, who, why };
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

export async function offered(context: Context, machine: Machine, name: string): Promise<Reading> {
    return await readOne(context, machine, await named(context, machine, name));
}

export async function run(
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
    asked: Asked = new Asked(),
): Promise<{
    machine: string;
    signins: {
        provider: string;
        label: string;
        state: string;
        who: string;
        why?: string;
        terminal?: boolean;
        absent?: boolean;
    }[];
    at: string;
}> {
    const at = machine.now();
    const providers =
        input.service === null
            ? await offeredOn(context, machine)
            : [await named(context, machine, input.service)];
    const readings = await read(context, machine, providers);
    for (const one of readings) {
        asked.keep(machine, one.provider.name, one.state, one.gone);
    }
    return {
        machine: machine.name(),
        signins: readings.map((one) => ({
            provider: one.provider.name,
            label: one.provider.label,
            state: one.state,
            who: one.who,
            ...(one.state === unread ? { why: one.why } : {}),
            ...(one.provider.terminal === true && isOut(one.state) ? { terminal: true } : {}),
            ...(one.gone ? { absent: true } : {}),
        })),
        at,
    };
}

type Started = {
    machine: string;
    provider: string;
    label: string;
    who?: string;
    session?: readonly string[];
};

// value: a sign-in to its end, and who it signed in though it was cancelled: none when it did not, or when the
// machine does not say.
async function endedAt(
    context: Context,
    machine: Machine,
    one: Provider,
): Promise<Reading | undefined> {
    try {
        await signedAt(context, machine, one);
    } catch (error) {
        const late = context.signal.aborted
            ? await briefly(uncancelled(context), async (own) => await readOne(own, machine, one))
            : { why: error };
        if ('answer' in late && late.answer.state === signedIn) {
            return late.answer;
        }
        throw endedBy(context, `${one.name} on ${machine.name()}`, error);
    }
    return undefined;
}

// invariant: a sign-in held at a terminal runs nothing here: with a person there it answers the words its entry
// declares, which the command line opens on the machine, and with none it is refused before the machine is asked
// anything. Nothing the service will ask or print passes through this call, so none of it can be kept, and the journal
// says the sign-in was asked for, never that it opened, which only the terminal knows, nor that it succeeded.
// invariant: any other waits for its program to end, then asks the provider who is signed in: that answer alone says so,
// never the program's exit. One that was cancelled asks it too, so a code used as it was cancelled is told.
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
            label: wanted.label,
            session: wanted['sign-in'],
        };
    }
    const { label, name } = wanted;
    progressOf(context).step(`ask ${label} for a sign-in`);
    const late = await endedAt(context, machine, wanted);
    progressOf(context).step('read who is signed in');
    const { state, who } = late ?? (await readOne(context, machine, wanted));
    if (state !== signedIn) {
        throw machineFailed.of(
            `${machine.name()}: the sign-in ended, and \`${wanted.who.join(' ')}\` does not say who is signed in`,
        );
    }
    return { machine: machine.name(), provider: name, label, ...(who === '' ? {} : { who }) };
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
                `a person signs in to ${one.label} at a terminal, never an apply: take ${name} out of signins, then run \`${program} accounts sign-in ${name} --on ${pasted(machine.name())}\``,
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

// invariant: a program that never says a sign-in expired is not started to look for one, nor is one `Asked` holds an
// answer of. A sign-in that expired stays a need until its provider says otherwise: a reading that fails is no answer.
export async function expired(
    context: Context,
    machine: Machine,
    asked: Asked = new Asked(),
): Promise<readonly Finding[]> {
    const every = await offeredOn(context, machine);
    const providers = every.filter((one) => one.expired !== undefined);
    const readings = await read(
        context,
        machine,
        providers.filter((one) => asked.due(machine, one.name)),
    );
    for (const one of readings) {
        asked.keep(machine, one.provider.name, one.state, one.gone);
    }
    const target = pasted(machine.name());
    return providers
        .filter((one) => asked.expired(machine, one.name))
        .map((one) => ({
            repair: `run \`${program} accounts sign-in ${one.name} --on ${target}\``,
            says: `the sign-in to ${one.label} has expired`,
        }));
}
