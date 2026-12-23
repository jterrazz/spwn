import { historyOf, remember } from '../../../../extension/bind.ts';
import type { Finding } from '../../../../extension/concepts.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { managerOutput, recording, recordTarget } from '../../../../kernel/confirmation/context.ts';
import { echoed } from '../../../../kernel/failure/failure.ts';
import { from, unexpected } from '../../../../kernel/failure/mode.ts';
import { night as nightDocument, nights } from '../../contract/documents.ts';
import type { Notice, Plan } from '../../contract/documents.ts';
import { planChanged } from '../../contract/modes.ts';
import type { Journal } from './gateway/journal.ts';
import { lastFollowed } from './history.ts';

const stopped = 'Spwn stopped before the end: ';
const waiting = 'new work from the file of your project waits for you: ';
const behind = 'it needs an administrator, so the night left it for you';
const before = 'as it did before this version; a source that joins it later will wait for you';
const added = 'Spwn updated what is installed and added nothing new from ';
const asks = '; run `';

// value: the failures whose own sentence speaks of a call, in the words of a night.
const plain = new Map([
    [planChanged.code, 'the file or the machine changed while Spwn worked'],
    [unexpected.code, 'something unexpected went wrong'],
]);

function word(said: string): string {
    return /^[\w@./-]+$/u.test(said) ? said : `'${said}'`;
}

function whole(says: string): Notice {
    return { key: '', says };
}

// value: a failure as a person reads it: its sentence, then what it failed on, screened and cut to `echo` characters.
function told(error: unknown): string {
    const failure = from(error);
    const on = [failure.subject, failure.said()].filter((one) => one !== '').join(': ');
    const says = plain.get(failure.mode.code) ?? failure.mode.when;
    return on === '' ? says : `${says} (${echoed(on)})`;
}

function review(machine: Machine): string {
    return `run \`${program} machinefile plan --on ${word(machine.name())}\` by day to see what is left`;
}

export function adminLeft(step: Plan['steps'][number]): Notice {
    return { key: step.key, says: `${step.does}: ${behind}` };
}

export function updateFailed(machine: Machine, error: unknown): Notice {
    return whole(
        `the update of what is installed failed, so nothing else ran: ${told(error)}; run \`${program} machinefile update --on ${word(machine.name())}\` by day to try it again`,
    );
}

export function stoppedLeft(machine: Machine, error: unknown): Notice {
    return whole(`${stopped}${told(error)}; ${review(machine)}`);
}

export function cutLeft(machine: Machine): Notice {
    return whole(`Spwn was interrupted twice and left the work for you; ${review(machine)}`);
}

function followAgain(machine: Machine, file: string): string {
    return `${program} machinefile follow --on ${word(machine.name())} ${word(file)}`;
}

export function unpinnedLeft(machine: Machine, file: string, why: string): Notice {
    return whole(`${added}${file}: ${why}; run \`${followAgain(machine, file)}\` to allow it`);
}

// invariant: the hour a file sets is no flag's to clear (`hourFollowed`), so its way out is to stop following it.
export function grantedLeft(machine: Machine, file: string, own: boolean): Notice {
    const out = own
        ? `${program} machinefile unfollow --on ${word(machine.name())}`
        : `${followAgain(machine, file)} --no-nightly`;
    return whole(
        `Spwn went on applying everything in ${file}, ${before}; run \`${out}\` if you want no night at all`,
    );
}

export function isGranted({ says }: Notice): boolean {
    return says.includes(before);
}

export function waitsLeft(machine: Machine, plan: Plan): Notice {
    const keys = [...new Set(plan.steps.map((step) => step.key))].join(', ');
    return whole(
        `${waiting}${keys}; run \`${program} machinefile apply --on ${word(machine.name())}\` to review it`,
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

// invariant: following the file again answers what the night said of its word, and a night turned off, or another file,
// answers everything a night left as a whole.
export async function followedAgain(
    context: Context,
    machine: Machine,
    now: { readonly nightly?: string; readonly same: boolean },
): Promise<void> {
    await drop(
        context,
        machine,
        (one) =>
            !now.same ||
            (one.key === '' &&
                (now.nightly === undefined || one.says.startsWith(added) || isGranted(one))),
    );
}

export async function appliedByDay(context: Context, machine: Machine): Promise<void> {
    await drop(
        context,
        machine,
        ({ says }) => says.startsWith(waiting) || says.startsWith(stopped) || says.endsWith(behind),
    );
}

// invariant: the needs say what stopped the last night as a whole, with its one command, while the machine follows a
// file, and never what only informs. A sentence that does not change keeps one need, so one cleared stays cleared.
export async function needed(context: Context, machine: Machine): Promise<readonly Finding[]> {
    const { file } = await lastFollowed(context, machine);
    if (file === '') {
        return [];
    }
    const history = await historyOf(nightDocument, context, machine, nights);
    const last = history.at(-1);
    return (last?.left ?? [])
        .filter((one) => one.key === '' && !isGranted(one))
        .map(({ says }) => {
            const at = says.lastIndexOf(asks);
            return { repair: says.slice(at + 2), says: `Last night: ${says.slice(0, at)}` };
        });
}

export type Tell = (
    context: Context,
    machine: Machine,
    ended: unknown,
    says?: string,
) => Promise<void>;

// invariant: a night nobody watches writes its own line. One that cannot be written changes nothing of the night,
// whose reason is already kept. What only informs is the output of a line that ended well.
export function telling(journal: Journal | undefined): Tell {
    const call = 'machinefile.nightly';
    return async (parent, machine, ended, says = '') => {
        const context = recording(parent, call);
        recordTarget(context, call, machine.name());
        managerOutput(context, { output: says });
        await journal?.keep(context, call, ended, { actor: 'upkeep' }).catch(() => undefined);
    };
}
