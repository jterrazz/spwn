import { unchanged } from '@spwn/core/extension';
import type { Context, Machine, Sight } from '@spwn/core/extension';

import {
    noJobManager,
    notRemoved,
    notYours,
    outside,
    spwnsOwn,
    unreadable,
} from '../../contract/automations.ts';
import {
    file,
    folder,
    groups,
    judge,
    labelled,
    notOf,
    own,
    program,
    read as readJobs,
    sorted,
    unfolded,
} from '../domain/automations.ts';
import type { Job } from '../domain/automations.ts';
import { same, unreadOf } from './marks.ts';
import type { Marks } from './marks.ts';

const listed = ['launchctl', 'list'];
const numbered = ['id', '-u'];

// value: the exit of a shell asked for a program it does not have.
const noProgram = 127;

type Shown = {
    readonly machine: string;
    readonly automations: readonly Job[];
    readonly folded: readonly { readonly group: string; readonly jobs: number }[];
};

// value: what a reach answers, or nothing when it is refused.
async function unless<T>(reach: () => Promise<T>): Promise<T | undefined> {
    try {
        return await reach();
    } catch {
        return undefined;
    }
}

// value: the labels of the jobs whose program is not installed. Their files are asked together, then the programs those
// name, so a Mac of hundreds of jobs is judged in a few commands and never in two for each job.
async function gone(
    context: Context,
    machine: Machine,
    jobs: readonly Job[],
): Promise<ReadonlySet<string>> {
    const named = new Map<string, string>();
    for (const { label } of jobs) {
        const name = own(label) ? undefined : fileName(label);
        if (name !== undefined) {
            named.set(label, name);
        }
    }
    if (named.size === 0) {
        return new Set();
    }
    const held = await unless(
        async () => await machine.readEach(context, folder, [...named.values()]),
    );
    const runs = new Map<string, string>();
    for (const [label, name] of named) {
        const plist = new TextDecoder().decode(held?.get(name) ?? new Uint8Array());
        const path = program(plist);
        if (labelled(plist) === label && path.startsWith('/')) {
            runs.set(label, path);
        }
    }
    if (runs.size === 0) {
        return new Set();
    }
    const there = await unless(
        async () => await machine.installedEach(context, [...new Set(runs.values())]),
    );
    return new Set(
        [...runs].flatMap(([label, path]) => (there?.get(path) === false ? [label] : [])),
    );
}

// value: the name of a job's file, none for a label no file can carry.
function fileName(label: string): string | undefined {
    try {
        return file(label);
    } catch {
        return undefined;
    }
}

// invariant: a machine whose shell has no `launchctl` has no job manager of a Mac, and is refused. A job is an orphan
// when its file, in the user's `~/Library/LaunchAgents`, carries its label and names a program that is not
// installed; a job whose file is not read there, on a machine the engine holds no door to among them, is not judged an orphan.
async function read(context: Context, machine: Machine): Promise<readonly Job[]> {
    let answered: { readonly exit: number; readonly output: string };
    try {
        answered = await machine.run(context, ...listed);
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
    if (answered.exit === noProgram) {
        throw noJobManager.of(machine.name());
    }
    if (answered.exit !== 0) {
        throw unreadable.of(
            `${machine.name()}: \`launchctl list\` answered exit ${String(answered.exit)}`,
        );
    }
    let jobs: readonly Job[];
    try {
        jobs = readJobs(answered.output);
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
    const orphans = await gone(context, machine, jobs);
    return sorted(jobs.map((job) => judge(job, orphans.has(job.label))));
}

// invariant: every job is judged, then the list says whole the groups that need the owner, and every other group as
// its count, unless it is asked for all.
export async function list(
    context: Context,
    machine: Machine,
    input: { readonly all: string },
): Promise<Shown> {
    const jobs = await read(context, machine);
    const counted = new Map<string, number>();
    const shown: Job[] = [];
    for (const job of jobs) {
        if (input.all !== 'true' && !unfolded.includes(job.group)) {
            counted.set(job.group, (counted.get(job.group) ?? 0) + 1);
            continue;
        }
        shown.push(job);
    }
    return {
        machine: machine.name(),
        automations: shown.map((job) => ({
            label: job.label,
            group: job.group,
            app: job.app,
            run: job.run,
            pid: job.pid,
            exit: job.exit,
        })),
        folded: groups.flatMap((group) => {
            const many = counted.get(group) ?? 0;
            return many > 0 ? [{ group, jobs: many }] : [];
        }),
    };
}

// value: the line a machine says to a program, trimmed; a program that does not answer is unread.
async function said(
    context: Context,
    machine: Machine,
    command: readonly string[],
): Promise<string> {
    let answered: { readonly exit: number; readonly output: string };
    try {
        answered = await machine.run(context, ...command);
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
    if (answered.exit !== 0 || answered.output.trim() === '') {
        throw unreadable.of(
            `${machine.name()}: \`${command.join(' ')}\` answered exit ${String(answered.exit)}`,
        );
    }
    return answered.output.trim();
}

async function ran(
    context: Context,
    machine: Machine,
    ...command: readonly string[]
): Promise<void> {
    let answered: { readonly exit: number };
    try {
        answered = await machine.run(context, ...command);
    } catch (error) {
        throw notRemoved.because(machine.name(), error);
    }
    if (answered.exit !== 0) {
        throw notRemoved.of(
            `${machine.name()}: \`${command.join(' ')}\` answered exit ${String(answered.exit)}`,
        );
    }
}

async function fileOf(
    context: Context,
    machine: Machine,
    label: string,
    name: string,
): Promise<Uint8Array> {
    try {
        return await machine.read(context, folder, name);
    } catch (error) {
        throw outside.because(`${machine.name()}: ${label}`, error);
    }
}

// value: what a removal would do, and the mark of the job it was read from.
type Plan = {
    readonly seen?: string;
    readonly steps: readonly string[];
    readonly writes: readonly string[];
};

type Labelled = { readonly label: string };

type Chosen = { readonly held: Uint8Array; readonly name: string; readonly uid: string };

// invariant: a job is removed only when its label is one the job manager lists for the machine's user and is not
// Spwn's own, refused before anything runs, and when its file is a plain file of one name right in the user's
// `~/Library/LaunchAgents`, read through the one door of files with no link followed, before anything runs: a job of
// every user from `/Library/LaunchAgents`, a link, a linked folder or a file that is not there is refused, and nothing
// is stopped; so is a file that gives another label, which is another job's. Then it is taken out of the user's own
// domain, and its file removed through the same door as it was read, unless it changed since. Nothing runs as root: a job of the whole system is refused with the line its administrator types.
async function chosen(context: Context, machine: Machine, label: string): Promise<Chosen> {
    if (own(label)) {
        throw spwnsOwn.of(label);
    }
    const jobs = await read(context, machine);
    if (!jobs.some((job) => job.label === label)) {
        throw notYours.of(`${machine.name()}: ${label}`);
    }
    let name: string;
    try {
        name = file(label);
    } catch (error) {
        throw outside.because(machine.name(), error);
    }
    const held = await fileOf(context, machine, label, name);
    const plist = new TextDecoder().decode(held);
    if (labelled(plist) !== label) {
        throw outside.of(`${machine.name()}: ${label}: ${folder}/${name} ${notOf(plist)}`);
    }
    return { held, name, uid: await said(context, machine, numbered) };
}

// invariant: a removal foretold is refused where the removal is, by the same reads, and stops nothing.
export async function removal(
    marks: Marks,
    context: Context,
    machine: Machine,
    { label }: Labelled,
): Promise<Plan> {
    const { held, name, uid } = await chosen(context, machine, label);
    const at = `${folder}/${name}`;
    const runs = program(new TextDecoder().decode(held));
    const what = runs === '' ? '' : `, which runs ${runs}`;
    return {
        seen: marks.of(machine, label, held),
        steps: [
            `Stop ${label} on ${machine.name()}${what}, by \`launchctl bootout gui/${uid}/${label}\``,
            `Delete its file ~/${at}, so it no longer starts by itself`,
        ],
        writes: [`${machine.name()}:~/${at}`],
    };
}

// value: the mark of the job a removal would take, which its question carries, or that it cannot be read: once it
// can be, the label typed for that asks again. A job the removal refuses is refused here, for a label typed would
// remove nothing.
export function asking(marks: Marks) {
    return async (context: Context, machine: Machine, { label }: Labelled): Promise<Sight> => {
        try {
            const { held } = await chosen(context, machine, label);
            return { seen: marks.of(machine, label, held) };
        } catch (error) {
            if (error instanceof Error && 'mode' in error && error.mode === unreadable) {
                return {
                    now: 'Spwn could not read this job, so it cannot tell if it changes before you answer',
                    seen: unreadOf(machine, label),
                };
            }
            throw error;
        }
    };
}

// invariant: the label typed removes the job its question showed: another file under it asks again before anything stops.
export async function remove(
    marks: Marks,
    context: Context,
    machine: Machine,
    { label }: Labelled,
): Promise<{ readonly machine: string; readonly label: string }> {
    const { held, name, uid } = await chosen(context, machine, label);
    const runs = program(new TextDecoder().decode(held));
    unchanged(
        context,
        `the job ${label}${runs === '' ? '' : `, which now runs ${runs}`}`,
        marks.of(machine, label, held),
    );
    await ran(context, machine, 'launchctl', 'bootout', `gui/${uid}/${label}`);
    try {
        if (!same(held, await machine.read(context, folder, name))) {
            throw new Error(
                'the job is stopped, and its file changed since it was read, so the file stays',
            );
        }
        await machine.remove(context, folder, name);
    } catch (error) {
        throw notRemoved.because(`${machine.name()}: ${label}`, error);
    }
    return { machine: machine.name(), label };
}
