import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import { noExtension } from '../../contract/extensions.ts';
import { badLines, badSince, logsUnread } from '../../contract/life.ts';
import type { Line, Logs } from '../../contract/life.ts';
import { interrupted } from '../../contract/status.ts';
import type { Log } from './gateway/log.ts';

type Life = {
    readonly extensions?: readonly string[];
    readonly clock: { readonly now: () => Date };
    readonly log: Log;
};

// value: how many lines are read when none is said.
const lastLines = 50;

const span = /^(?<count>[1-9][0-9]*)(?<unit>[mhd])$/u;

const units: Readonly<Record<string, number>> = { d: 86_400_000, h: 3_600_000, m: 60_000 };

function counted(lines: string): number {
    if (lines === '') {
        return lastLines;
    }
    const count = /^\+?[0-9]+$/u.test(lines) ? Number(lines) : Number.NaN;
    if (!Number.isSafeInteger(count)) {
        throw badLines.of(lines);
    }
    return count;
}

function sinceOf(since: string, now: Date): number | undefined {
    if (since === '') {
        return undefined;
    }
    const parts = span.exec(since)?.groups;
    if (parts === undefined) {
        throw badSince.of(since);
    }
    return now.getTime() - Number(parts.count) * (units[parts.unit ?? ''] ?? 0);
}

// invariant: the lines are the last ones the engine wrote, oldest first: filtered by the part that wrote them, then by
// how far back from the clock, then cut to the number asked from the end. While it follows, each line written after is
// answered as it comes, under the same filters, and no count cuts it.
export async function logs(
    context: Context,
    input: {
        readonly extension: string;
        readonly follow: string;
        readonly lines: string;
        readonly since: string;
    },
    each: (logs: Logs) => void,
    life: Life,
): Promise<void> {
    const known = [...new Set(['engine', ...(life.extensions ?? [])])].toSorted();
    if (input.extension !== '' && !known.includes(input.extension)) {
        throw noExtension.of(`${input.extension}. Known names: ${known.join(', ')}`);
    }
    const count = counted(input.lines);
    const since = sinceOf(input.since, life.clock.now());
    const shownOf = (lines: readonly Line[]): readonly Line[] =>
        lines.filter((line) => {
            if (input.extension !== '' && line.from !== input.extension) {
                return false;
            }
            const at = Date.parse(line.at);
            return since === undefined || (!Number.isNaN(at) && at >= since);
        });
    let first = true;
    try {
        await life.log.read(context, input.follow !== '', (lines) => {
            const shown = shownOf(lines);
            if (first) {
                first = false;
                each({ lines: count > 0 && shown.length > count ? shown.slice(-count) : shown });
                return;
            }
            if (shown.length > 0) {
                each({ lines: shown });
            }
        });
    } catch (error) {
        const failure = from(error);
        throw failure.mode.code === interrupted.code ? failure : logsUnread.of(failure.subject);
    }
}
