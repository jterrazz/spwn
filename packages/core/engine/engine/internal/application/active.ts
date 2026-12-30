import { applies } from '../../../../extension/adapter.ts';
import type { Extension } from '../../../../extension/extension.ts';
import type { Machine, Traits } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { badSwitches, lent } from '../../../host/host.ts';
import { notLetGo, switchUnread } from '../../contract/switches.ts';
import type { Aimed, Switches } from './switches.ts';

// value: what a machine says it is, as the engine last read it.
export type Told = (context: Context, machine: string) => Promise<Traits>;

// value: what the one gate reads: what a machine says it is, and the switches of the parts.
export type Gate = {
    readonly told: Told;
    readonly switches: Pick<Switches, 'holds' | 'turnedOn'>;
};

// value: the gate over what the machines say they are, as the engine keeps it, and the switches.
export function gateOf(
    known: { readonly of: (context: Context, machine: string) => Promise<Traits> },
    switches: Gate['switches'],
): Gate {
    return { switches, told: async (context, machine) => await known.of(context, machine) };
}

// value: whether a part applies to a machine, as the machine's facts resolve its adapters.
export async function here(
    gate: Gate,
    context: Context,
    part: Extension,
    machine: string,
): Promise<boolean> {
    return part.adapters === undefined || applies(part, await gate.told(context, machine));
}

// invariant: the one gate: a part is active on a machine where it applies and is on there. A part of the core, which no
// switch turns, is active wherever it applies. The jobs and the checks read this one function: a part off or not
// applying runs no job and reads no check there, and one whose switch cannot be read throws, so neither runs and each
// says why.
export async function active(
    gate: Gate,
    context: Context,
    part: Extension,
    machine: string,
): Promise<boolean> {
    if (!(await here(gate, context, part, machine))) {
        return false;
    }
    if (!gate.switches.holds(part.name)) {
        return true;
    }
    return await switchedOn(gate.switches, context, part.name, machine);
}

// invariant: whether a part's switch is on, or why it could not be read, in one refusal every reader of it says alike.
export async function switchedOn(
    switches: Pick<Switches, 'turnedOn'>,
    context: Context,
    name: string,
    machine: string,
): Promise<boolean> {
    try {
        return await switches.turnedOn(context, machine, name);
    } catch (error) {
        throw switchUnread.because(`${name} on ${machine}`, error);
    }
}

// invariant: a line of the followed file that cannot be read has its own need (`linesCheck`), so the jobs and the checks
// of its extension wait in silence: they neither fail at each beat nor say it again. A switch that could not be read
// for any other reason is theirs to say.
export async function working(
    gate: Gate,
    context: Context,
    part: Extension,
    machine: string,
): Promise<boolean> {
    try {
        return await active(gate, context, part, machine);
    } catch (error) {
        const said = from(error);
        if (
            said.mode.code === switchUnread.code &&
            from(said.unwrap()).mode.code === badSwitches.code
        ) {
            return false;
        }
        throw error;
    }
}

// invariant: the tree alone lists a page whose switch cannot be read: it is opened to the reason, which hiding it would
// keep from its owner. Nothing of the part runs.
export async function listable(
    gate: Gate,
    context: Context,
    part: Extension,
    machine: string,
): Promise<boolean> {
    try {
        return await active(gate, context, part, machine);
    } catch (error) {
        if (from(error).mode.code === switchUnread.code) {
            return true;
        }
        throw error;
    }
}

// invariant: a switch turned off lets go what its part keeps alive on the machine: the part's `leaves` runs once the
// row is written, through the part's handle there, and is waited for; a part that does not apply there holds nothing
// there and is not asked. It uninstalls nothing. The switch is off whatever it fails with, and the failure is said, so
// what is still held is known: the same ask writes the same row and lets go again. The machine is the one the switch
// answers, by its id; one the turn leaves on there is not asked.
export function leaving<Answer extends { readonly machine: string; readonly on: boolean }>(
    turn: (context: Context, input: Aimed) => Promise<Answer>,
    parts: readonly Extension[],
    opened: (part: Extension) => (context: Context, machine: string) => Promise<Machine>,
    gate: Gate,
): (context: Context, input: Aimed) => Promise<Answer> {
    return async (context, input) => {
        const answer = await turn(context, input);
        const part = parts.find((one) => one.name === input.extension);
        const { leaves } = part ?? {};
        if (answer.on || part === undefined || leaves === undefined) {
            return answer;
        }
        try {
            if (await here(gate, context, part, answer.machine)) {
                await lent(part.name, await opened(part)(context, answer.machine), async (own) => {
                    await leaves(context, own);
                });
            }
        } catch (error) {
            throw notLetGo.because(`${part.name} on ${answer.machine}`, error);
        }
        return answer;
    };
}
