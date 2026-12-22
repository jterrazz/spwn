import { historyOf, remember } from '../../../../extension/bind.ts';
import type { Finding } from '../../../../extension/concepts.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { recording, recordTarget } from '../../../../kernel/confirmation/context.ts';
import { echoed } from '../../../../kernel/failure/failure.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { night as nightDocument, nights } from '../../contract/documents.ts';
import type { Notice, Plan } from '../../contract/documents.ts';
import type { Journal } from './gateway/journal.ts';
import { lastFollowed } from './history.ts';

const stopped = 'the night stopped before it finished: ';
const waiting = 'new work waits for you, since the night applies no file of a project: ';
const behind = 'an admin step, which the night never takes; it is behind, and needs you by day';
const asks = '; run `';

function word(said: string): string {
    return /^[\w@./-]+$/u.test(said) ? said : `'${said}'`;
}

function whole(says: string): Notice {
    return { key: '', says };
}

// value: a failure as a notice says it: its code then its words, screened and cut to `echo` characters.
function told(error: unknown): string {
    const failure = from(error);
    const words = [failure.subject, failure.said()].filter((one) => one !== '').join(': ');
    return words === '' ? failure.mode.code : `${failure.mode.code}: ${echoed(words)}`;
}

function review(machine: Machine): string {
    return `run \`spwn machinefile plan --on ${word(machine.name())}\` by day to see what is left`;
}

export function adminLeft(step: Plan['steps'][number]): Notice {
    return { key: step.key, says: `${step.does}: ${behind}` };
}

export function updateFailed(error: unknown): Notice {
    return whole(
        `the night's update failed, leaving the plan for review: ${told(error)}; run \`spwn machinefile update\` by day to see it again`,
    );
}

export function stoppedLeft(machine: Machine, error: unknown): Notice {
    return whole(`${stopped}${told(error)}; ${review(machine)}`);
}

export function cutLeft(machine: Machine): Notice {
    return whole(`the night was interrupted twice before it finished; ${review(machine)}`);
}

export function unpinnedLeft(machine: Machine, file: string): Notice {
    return whole(
        `the night no longer applies new work on its own: nobody allowed it to for ${file} as it is shared now; run \`spwn machinefile follow --on ${word(machine.name())} ${word(file)}\` to turn it on again`,
    );
}

export function waitsLeft(machine: Machine, plan: Plan): Notice {
    const keys = [...new Set(plan.steps.map((step) => step.key))].join(', ');
    return whole(
        `${waiting}${keys}; run \`spwn machinefile apply --on ${word(machine.name())}\` to review it`,
    );
}

// invariant: what the last night left is dropped once a person answered it, and what they did not answer stays.
async function drop(
    context: Context,
    machine: Machine,
    answered: (one: Notice) => boolean,
): Promise<void> {
    const history = await historyOf(nightDocument, context, machine, nights);
    const last = history.at(-1);
    const { left = [], ...rest } = last ?? { hour: '', at: '' };
    const kept = left.filter((one) => !answered(one));
    if (kept.length < left.length) {
        await remember(context, machine, nights, {
            ...rest,
            ...(kept.length === 0 ? {} : { left: kept }),
        });
    }
}

export async function followedAgain(
    context: Context,
    machine: Machine,
    file: string,
    was: string,
): Promise<void> {
    const { says } = unpinnedLeft(machine, file);
    await drop(context, machine, (one) => file !== was || one.says === says);
}

export async function appliedByDay(context: Context, machine: Machine): Promise<void> {
    await drop(
        context,
        machine,
        ({ says }) => says.startsWith(waiting) || says.startsWith(stopped) || says.endsWith(behind),
    );
}

// invariant: the needs say what stopped the last night as a whole, with its one command, while the machine follows a
// file. A sentence that does not change keeps one need, so a person who cleared it is not told again.
export async function needed(context: Context, machine: Machine): Promise<readonly Finding[]> {
    const { file } = await lastFollowed(context, machine);
    if (file === '') {
        return [];
    }
    const history = await historyOf(nightDocument, context, machine, nights);
    const last = history.at(-1);
    return (last?.left ?? [])
        .filter((one) => one.key === '')
        .map(({ says }) => {
            const at = says.lastIndexOf(asks);
            return { repair: says.slice(at + 2), says: `Last night: ${says.slice(0, at)}` };
        });
}

export type Tell = (context: Context, machine: Machine, ended: unknown) => Promise<void>;

// invariant: a night nobody watches writes its own line. One that cannot be written changes nothing of the night,
// whose reason is already kept.
export function telling(journal: Journal | undefined): Tell {
    const call = 'machinefile.nightly';
    return async (parent, machine, ended) => {
        const context = recording(parent, call);
        recordTarget(context, call, machine.name());
        await journal?.keep(context, call, ended, { actor: 'upkeep' }).catch(() => undefined);
    };
}
