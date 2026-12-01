import { because, of, text } from '../../core/extension/extension.js';
import type { Asked, Document, Machine } from '../../core/extension/extension.js';
import {
    NoJobManager,
    NotRemoved,
    NotYours,
    Outside,
    Released,
    SpwnsOwn,
    Unreadable,
} from './contract.js';
import type { Automations, Removed } from './contract.js';
import { file, folder, groups, judge, own, program, read, sorted, unfolded } from './domain.js';
import type { Job } from './domain.js';

// value: the exit of a shell asked for a program it does not have.
const noProgram = 127;

async function gone(machine: Machine, job: Job): Promise<boolean> {
    if (own(job.label)) {
        return false;
    }
    try {
        const named = program(
            new TextDecoder().decode(await machine.read(folder, file(job.label))),
        );
        return named.startsWith('/') && !(await machine.installed(named));
    } catch {
        return false;
    }
}

// invariant: a machine whose shell has no `launchctl` has no job manager of a Mac, and is refused. A job is an orphan
// when its file, in the user's `~/Library/LaunchAgents`, names a program that is not installed; a job whose file is
// not read there is not judged an orphan.
async function jobs(asked: Asked, machine: Machine): Promise<Job[]> {
    let answered;
    try {
        answered = await machine.run(asked, 'launchctl', 'list');
    } catch (error) {
        throw because(Unreadable, machine.name, error);
    }
    if (answered.exit === noProgram) {
        throw of(NoJobManager, machine.name);
    }
    if (answered.exit !== 0) {
        throw of(Unreadable, `${machine.name}: \`launchctl list\` answered exit ${answered.exit}`);
    }
    let listed: Job[];
    try {
        listed = read(answered.output);
    } catch (error) {
        throw because(Unreadable, machine.name, error);
    }
    const judged = await Promise.all(
        listed.map(async (job) =>
            judge(job, await gone(machine, job), machine.released().owns(job.label)),
        ),
    );
    return sorted(judged);
}

// invariant: every job is judged, then the list says whole the groups that need the owner, and every other group as
// its count, unless it is asked for all.
export async function list(asked: Asked, machine: Machine, input: Document): Promise<Automations> {
    const shown: Automations = { machine: machine.name, automations: [], folded: [] };
    const counted = new Map<string, number>();
    for (const job of await jobs(asked, machine)) {
        if (text(input, 'all') !== 'true' && !unfolded.includes(job.group)) {
            counted.set(job.group, (counted.get(job.group) ?? 0) + 1);
            continue;
        }
        shown.automations.push({
            label: job.label,
            group: job.group,
            app: job.app,
            run: job.run,
            pid: job.pid,
            exit: job.exit,
        });
    }
    for (const group of groups) {
        const held = counted.get(group) ?? 0;
        if (held > 0) {
            shown.folded.push({ group, jobs: held });
        }
    }
    return shown;
}

// invariant: a job is removed only when its label is one the job manager lists for the machine's user and is neither
// Spwn Next's own nor one the released Spwn owns on the machine, each refused in that order before anything runs, and
// when its file is a plain file of one name right in the user's `~/Library/LaunchAgents`, read before anything runs.
// Then it is taken out of the user's own domain, and its file removed through the same door as it was read. Nothing
// runs as root.
export async function remove(asked: Asked, machine: Machine, input: Document): Promise<Removed> {
    const label = text(input, 'label');
    if (own(label)) {
        throw of(SpwnsOwn, label);
    }
    if (machine.released().owns(label)) {
        throw of(Released, label);
    }
    const listed = await jobs(asked, machine);
    if (!listed.some((job) => job.label === label)) {
        throw of(NotYours, `${machine.name}: ${label}`);
    }
    let named: string;
    try {
        named = file(label);
    } catch (error) {
        throw because(Outside, machine.name, error);
    }
    try {
        await machine.read(folder, named);
    } catch (error) {
        throw because(Outside, `${machine.name}: ${label}`, error);
    }
    const user = await machine.run(asked, 'id', '-u').catch((error: unknown) => {
        throw because(Unreadable, machine.name, error);
    });
    if (user.exit !== 0 || user.output.trim() === '') {
        throw of(Unreadable, `${machine.name}: \`id -u\` answered exit ${user.exit}`);
    }
    const out = await machine
        .run(asked, 'launchctl', 'bootout', `gui/${user.output.trim()}/${label}`)
        .catch((error: unknown) => {
            throw because(NotRemoved, machine.name, error);
        });
    if (out.exit !== 0) {
        throw of(
            NotRemoved,
            `${machine.name}: \`launchctl bootout gui/${user.output.trim()}/${label}\` answered exit ${out.exit}`,
        );
    }
    try {
        await machine.remove(folder, named);
    } catch (error) {
        throw because(NotRemoved, `${machine.name}: ${label}`, error);
    }
    return { machine: machine.name, label };
}
