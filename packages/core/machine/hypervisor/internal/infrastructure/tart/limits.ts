import { interrupted } from '../../../../../engine/system/contract/errors.ts';
import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { stalled } from '../../../contract/modes.ts';

// value: how long a run of `tart` may go with no sign of progress, in milliseconds, and what is left undone when it is
// ended there. A run that tells none is held to that time whole.
export type Limit = { readonly quiet: number; readonly undone: string };

// value: a wait of so many milliseconds, which ends at once when its signal is aborted.
export type Pace = (ms: number, cancelled: AbortSignal) => Promise<void>;

// value: how long a run told to end is waited for: its door kills it after two seconds, and one the system cannot kill
// yet, stuck on a disk, is let go of.
const grace = 10_000;

// value: the longest step between two looks for a sign.
const longest = 30_000;

const second = 1000;
const half = 'it may be half done';

// value: a list reads the state of each guest and nothing else; a stop is given 30 s by `tart` itself, which then kills
// the guest; a clone tells its progress, so it is judged by its silence alone; the others write a configuration or
// take a folder away.
const limits: Readonly<Record<string, Limit>> = {
    clone: { quiet: 300 * second, undone: 'the machine or image may not be made' },
    delete: { quiet: 300 * second, undone: half },
    list: { quiet: 20 * second, undone: 'nothing was read' },
    rename: { quiet: 300 * second, undone: half },
    set: { quiet: 300 * second, undone: half },
    stop: { quiet: 60 * second, undone: 'the machine may still run' },
};

// invariant: a `tart run` is its machine, so none is ever held to a time. A command in a guest is held to none here,
// since only the guest's agent says whether it lives, and an address is given its own wait and a little more.
export function limitOf({ args = [] }: Command): Limit | undefined {
    const [verb = ''] = args;
    if (verb === 'exec') {
        return { quiet: Number.POSITIVE_INFINITY, undone: half };
    }
    if (verb === 'ip') {
        const wait = Number(args[args.indexOf('--wait') + 1]);
        return { quiet: (wait + 30) * second, undone: 'its address was not read' };
    }
    return Object.hasOwn(limits, verb) ? limits[verb] : undefined;
}

type Asked = {
    readonly command: Command;
    readonly limit: Limit;
    // value: what grows while the run goes on, none when it cannot be read.
    readonly moved: () => Promise<number | undefined>;
    readonly pace: Pace;
};

// value: answers once the run gave no sign for its time, or once its caller ended it and it has not ended since.
async function late(
    context: Context,
    over: AbortSignal,
    asked: Asked,
    heard: () => number,
): Promise<undefined> {
    const { limit, moved, pace } = asked;
    const step = Math.min(limit.quiet / 10, longest);
    const either = AbortSignal.any([over, context.signal]);
    let said = heard();
    let size = await Promise.race([moved(), pace(step, either)]);
    let quiet = 0;
    while (quiet < limit.quiet && !either.aborted) {
        await pace(step, either);
        const now = (await Promise.race([moved(), pace(step, either)])) ?? size;
        quiet = heard() === said && now === size ? quiet + step : 0;
        said = heard();
        size = now;
    }
    if (context.signal.aborted) {
        await pace(grace, over);
    }
    return undefined;
}

async function settled(running: Promise<Ran>): Promise<Ran | true> {
    try {
        return await running;
    } catch {
        return true;
    }
}

function wordsOf({ command, limit }: Asked, ended: boolean): string {
    const { args = [] } = command;
    const [verb = '', first = ''] = args;
    const name = verb === 'stop' || verb === 'clone' ? (args.at(-1) ?? '') : first;
    const subject = verb === 'list' ? '' : `${name}: `;
    const time = String(limit.quiet / 1000);
    const end = ended ? 'was ended' : 'was told to end and has not yet';
    return `${subject}tart ${verb} gave no sign for ${time} s and ${end}; ${limit.undone}`;
}

// invariant: a run of `tart` that gives no sign of progress for its time is ended for good, with what it started, and
// whoever waits is answered even when the system cannot end it yet: nothing of the engine is held by it. One whose
// caller ended it is let go of the same way. A sign is a word it says, or what it fetches growing on the disk.
export async function limited(
    context: Context,
    asked: Asked,
    run: (context: Context, command: Command) => Promise<Ran>,
): Promise<Ran> {
    const { command, limit, pace } = asked;
    const [within, end] = withCancel(context);
    const over = new AbortController();
    let words = 0;
    const heard = (said: string): void => {
        words += 1;
        command.heard?.(said);
    };
    const running = run(within, Number.isFinite(limit.quiet) ? { ...command, heard } : command);
    try {
        const ran = await Promise.race([running, late(context, over.signal, asked, () => words)]);
        if (ran !== undefined) {
            return ran;
        }
        if (context.signal.aborted) {
            throw interrupted.of(command.program);
        }
        end();
        const last = await Promise.race([settled(running), pace(grace, over.signal)]);
        if (typeof last === 'object') {
            return last;
        }
        throw stalled.of(wordsOf(asked, last === true));
    } finally {
        over.abort();
    }
}
