import { changed } from '../../../../../engine/system/contract/errors.ts';
import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { workOf } from '../../../contract/work.ts';
import type { Orphan, Work, Works } from '../../../contract/work.ts';
import { lister, programs } from './home.ts';
import type { Runs } from './run.ts';
import { absent, nothing, withoutCancel } from './said.ts';

// value: the folder of the runs under way in the engine's folder of data, and how much of one is read.
const folder = 'runs';
const most = 16 * 1024;

// value: the name a run is kept under, its pid and its start; the draft a write lands through never reads as one.
const record = /^\d+-\d+$/u;

// value: how far apart two readings of one start may be, how long a run told to end is given, and each look at it.
const drift = 2000;
const grace = 2000;
const look = 50;

// value: a run kept while it lasts: the work it is for, its pid, its parent and its start as the system says them, and
// the words it was started by, never what is run inside a guest.
type Child = Work & {
    readonly parent: number;
    readonly pid: number;
    readonly started: string;
    readonly words: string;
};

type Seen = { readonly parent: number; readonly started: string; readonly words: string };

const line =
    /^\s*(?<parent>\d+)\s+(?<started>[A-Z][a-z]{2} [A-Z][a-z]{2} [ \d]\d [\d:]{8} \d{4})\s+(?<words>[\s\S]*)$/u;

const months = 'JanFebMarAprMayJunJulAugSepOctNovDec';
const epoch = 719_469;

// value: the milliseconds since 1970 of a start the system says in UTC, such as `Thu Dec 24 10:00:05 2026`, counted
// from its own words, no clock read; no number for what says no such start.
function momentOf(started: string): number {
    const [, month = '', day, clock = '', year] = started.trim().split(/\s+/u);
    const [hours = Number.NaN, minutes = Number.NaN, seconds = Number.NaN] = clock
        .split(':')
        .map(Number);
    const since = (months.indexOf(month) / 3 + 10) % 12;
    const years = Number(year) - (since > 9 ? 1 : 0);
    const leaps = Math.floor(years / 4) - Math.floor(years / 100) + Math.floor(years / 400);
    const days = 365 * years + leaps + Math.floor((153 * since + 2) / 5) + Number(day) - epoch;
    return (((days * 24 + hours) * 60 + minutes) * 60 + seconds) * 1000;
}

// value: what the system says of the process that has a number now, none when none has it.
async function seen(context: Context, runs: Runs, pid: number): Promise<Seen | undefined> {
    const told = await runs.system(context, {
        args: ['-ww', '-o', 'ppid=', '-o', 'lstart=', '-o', 'command=', '-p', String(pid)],
        env: [`PATH=${programs}`, 'LC_ALL=C', 'TZ=UTC0'],
        program: lister,
    });
    if (told.exit !== 0 && `${told.output}${told.errors}`.trim() === '') {
        return undefined;
    }
    const said = line.exec(told.output.trimEnd())?.groups;
    if (told.exit !== 0 || said === undefined) {
        throw new Error(`The runs of this computer could not be read: ${told.errors.trim()}`);
    }
    const { parent, started = '', words = '' } = said;
    return { parent: Number(parent), started, words };
}

// value: the words a run is known by: all of a clone's, a program's up to its guest; none for any other run.
function wordsOf({ args = [], program }: Command): string | undefined {
    const [verb, second] = args;
    if (verb === 'clone') {
        return [program, ...args].join(' ');
    }
    return verb === 'exec'
        ? [program, ...args.slice(0, second === '-i' ? 3 : 2)].join(' ')
        : undefined;
}

function parsed(bytes: Uint8Array): object {
    try {
        const raw: unknown = JSON.parse(new TextDecoder().decode(bytes));
        return typeof raw === 'object' && raw !== null ? raw : {};
    } catch {
        return {};
    }
}

function childOf(bytes: Uint8Array): Child | undefined {
    const raw = parsed(bytes);
    const read = (name: keyof Child): unknown => Reflect.get(raw, name);
    const [act, guest, parent, pid] = [read('act'), read('guest'), read('parent'), read('pid')];
    const [started, words] = [read('started'), read('words')];
    if ((act !== 'build' && act !== 'fetch') || typeof guest !== 'string') {
        return undefined;
    }
    if (!Number.isSafeInteger(parent) || !Number.isSafeInteger(pid) || Number(pid) <= 1) {
        return undefined;
    }
    return typeof started === 'string' && typeof words === 'string' && words !== ''
        ? { act, guest, parent: Number(parent), pid: Number(pid), started, words }
        : undefined;
}

// value: a run as it was written down, none when it ended since or when what is there says none.
async function childIn(context: Context, files: Files, name: string): Promise<Child | undefined> {
    try {
        const { bytes } = await files.read(context, `${folder}/${name}`, most);
        return childOf(bytes);
    } catch (error) {
        if (absent(error)) {
            return undefined;
        }
        throw error;
    }
}

// invariant: a process is the one kept only by its number, its start and its words together, so a number taken by
// another since, or a `tart` a person runs by hand, is never one of ours.
function same(kept: Child, now: Seen): boolean {
    return (
        Math.abs(momentOf(now.started) - momentOf(kept.started)) <= drift &&
        (now.words === kept.words || now.words.startsWith(`${kept.words} `))
    );
}

// invariant: a record is never written twice, so one that changed since it was read was dropped by another at once.
async function dropped(context: Context, files: Files, name: string): Promise<void> {
    try {
        const { seen: there } = await files.read(context, `${folder}/${name}`, most);
        await files.remove(context, `${folder}/${name}`, there);
    } catch (error) {
        if (!absent(error) && held(error)?.mode.code !== changed.code) {
            throw error;
        }
    }
}

// value: a command written down from its start to its end, when it is a clone or a program of a build or a fetch; run
// as it is otherwise.
// invariant: a run that could not be written down goes on: it is only not found if this engine is killed.
export async function writtenDown<T>(
    context: Context,
    at: { readonly files: Files | undefined; readonly runs: Runs },
    command: Command,
    run: (command: Command) => Promise<T>,
): Promise<T> {
    const { files, runs } = at;
    const work = workOf(context);
    const words = work === undefined ? undefined : wordsOf(command);
    if (files === undefined || work === undefined || words === undefined) {
        return await run(command);
    }
    const lasting = withoutCancel(context);
    const keep = async (pid: number): Promise<string | undefined> => {
        try {
            const now = await seen(lasting, runs, pid);
            if (now === undefined) {
                return undefined;
            }
            const { parent, started } = now;
            const child: Child = { ...work, parent, pid, started, words };
            const name = `${String(pid)}-${String(momentOf(started))}`;
            await files.make(lasting, folder);
            await files.write(lasting, `${folder}/${name}`, {
                data: new TextEncoder().encode(JSON.stringify(child)),
                mode: 0o600,
                seen: nothing,
            });
            return name;
        } catch {
            return undefined;
        }
    };
    let keeping: Promise<string | undefined> | undefined;
    try {
        return await run({
            ...command,
            started: (pid) => {
                keeping = keep(pid);
            },
        });
    } finally {
        const name = await keeping;
        if (name !== undefined) {
            await dropped(lasting, files, name).catch(() => undefined);
        }
    }
}

// value: the run written down under a name, when an engine that ended left it.
// invariant: a run whose parent is still the engine that started it is under way, never left; one that is no longer
// there, or whose number is another's now, leaves nothing and is forgotten.
async function orphan(
    context: Context,
    at: { readonly files: Files; readonly runs: Runs },
    name: string,
): Promise<Child | undefined> {
    const child = await childIn(context, at.files, name);
    const now = child && (await seen(context, at.runs, child.pid));
    if (child === undefined || now === undefined || !same(child, now)) {
        await dropped(context, at.files, name);
        return undefined;
    }
    return now.parent === child.parent ? undefined : child;
}

async function names(context: Context, files: Files): Promise<readonly string[]> {
    try {
        const all = await files.list(context, folder);
        return all.filter((name) => record.test(name));
    } catch (error) {
        if (absent(error)) {
            return [];
        }
        throw error;
    }
}

// value: the runs earlier engines left, read from what they wrote down: `swept` takes back what an ended clone had
// half fetched.
export function orphansIn(
    files: () => Files | undefined,
    runs: Runs,
    swept: (context: Context) => Promise<unknown>,
): Works {
    const left: Works['left'] = async (context) => {
        const door = files();
        if (door === undefined) {
            return [];
        }
        const found: Orphan[] = [];
        for (const kept of await names(context, door)) {
            const child = await orphan(context, { files: door, runs }, kept);
            if (child !== undefined) {
                found.push({ act: child.act, guest: child.guest, kept });
            }
        }
        return found;
    };
    // invariant: the run is read again before each signal, and the signal goes to the group it leads, by its number.
    const end: Works['end'] = async (context, { kept }) => {
        const door = files();
        if (door === undefined) {
            return;
        }
        for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
            for (let waited = 0; waited <= grace; waited += look) {
                const child = await orphan(context, { files: door, runs }, kept);
                if (child === undefined) {
                    await swept(context);
                    return;
                }
                if (waited === 0) {
                    await runs.signalled(child.pid, signal);
                }
                await runs.hosting.wait(look, context.signal);
            }
        }
        throw new Error('A run of an earlier engine was told to end and has not ended.');
    };
    return { end, left };
}
