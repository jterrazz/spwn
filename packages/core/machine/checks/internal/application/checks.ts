import type { Machine } from '../../../../extension/machine.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { verdictOf } from '../../../overview/contract/rows.ts';
import type { Judged, Row, Verdict } from '../../../overview/contract/rows.ts';
import { noCheck } from '../../contract/checks.ts';
import type { Checked, Fleet, Last } from '../../contract/checks.ts';
import { matching, merged } from '../domain/results.ts';
import type { Saved } from '../domain/results.ts';
import type { Expected } from './expectations.ts';

type Common = {
    readonly expected: Expected;
    readonly clock: () => Date;
    readonly creation: (context: Context, machine: string) => Promise<string>;
    readonly file: (context: Context, machine: string) => Promise<string>;
};
export type Reader = Common & {
    readonly judges: (context: Context, machine: Machine, only?: string) => Promise<Judged>;
    readonly amend: (
        context: Context,
        key: string,
        change: (current: Saved | undefined) => Saved,
    ) => Promise<void>;
};
export type Listing = Common & {
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly device: (context: Context) => Promise<string>;
    readonly get: (context: Context, key: string) => Promise<Saved | undefined>;
};

export async function checked(
    given: Reader,
    context: Context,
    handle: Machine,
    only: null | string,
): Promise<Checked> {
    const machine = handle.name();
    const key = await given.creation(context, machine);
    const machinefile = await given.file(context, machine);
    const judged = await given.judges(context, handle, only ?? undefined);
    if (only !== null && judged.rows.length === 0) {
        throw noCheck.of(only);
    }
    const answer = { ...judged, machine, at: given.clock().toISOString() };
    const expected =
        only === null ? undefined : await given.expected(context, machine, machinefile);
    await given.amend(context, key, (current) => {
        const combined = merged(current, answer, machinefile, only === null ? null : [only]);
        return expected === undefined ? combined : matching(combined, expected);
    });
    return answer;
}

// value: how old a date may be, in milliseconds, before a result that says the same is dated again: half of what the list
// calls stale, so a check that is read by itself is never said stale there.
const dated = 43_200_000;

// value: a row as one text, whatever the order its fields were written in.
function worded(row: Row | undefined): string {
    return marshal(Object.entries(row ?? {}).toSorted(([one], [other]) => (one < other ? -1 : 1)));
}

// invariant: what the needs read is kept as a run would keep it, and written only when it says another thing or its date
// grows old, so needs read all day write next to nothing. The rows no need reads stay as they were.
export async function recorded(
    given: Pick<Listing, 'clock' | 'creation' | 'file' | 'get'> & Pick<Reader, 'amend'>,
    context: Context,
    machine: string,
    read: readonly Row[],
): Promise<void> {
    const now = given.clock();
    const machinefile = await given.file(context, machine);
    const key = await given.creation(context, machine);
    const saved = await given.get(context, key);
    const held = saved?.machinefile === machinefile ? saved : undefined;
    const rows = read.filter((row) => {
        const before = held?.rows.find((one) => one.item === row.item);
        const age = now.getTime() - Date.parse(held?.observed[row.item] ?? '');
        return !(age >= 0 && age < dated) || worded(before) !== worded(row);
    });
    if (rows.length > 0) {
        const answer = { at: now.toISOString(), rows };
        const names = rows.map((one) => one.item);
        await given.amend(context, key, (current) => merged(current, answer, machinefile, names));
    }
}

// value: the two verdicts of a machine nothing is expected of: it follows no file, or its file expects no check.
const followsNone = 'No Machinefile';
const expectsNone = 'No checks expected';

// invariant: counts describe only the rows shown (ADR-040). Coverage and age
// qualify their verdict without inventing observations for missing checks.
function observedVerdict(
    known: Saved | undefined,
    expected: ReadonlyMap<string, string> | undefined,
    file: string,
    now: Date,
): Verdict {
    const rows = known?.rows ?? [];
    const result = verdictOf(rows);
    if (file === '') {
        return { ...result, says: followsNone };
    }
    if (expected === undefined) {
        return { ...result, says: 'Machinefile unreadable' };
    }
    if (expected.size === 0) {
        return { ...result, says: expectsNone };
    }
    if (rows.length === 0 || result.differ > 0 || result.unread > 0) {
        return result;
    }
    const names = new Set(rows.map((one) => one.item));
    if (names.size !== expected.size || names.size !== rows.length) {
        return { ...result, says: `${names.size} of ${expected.size} checked` };
    }
    const stale = rows.filter((one) => {
        const age = now.getTime() - Date.parse(known?.observed[one.item] ?? '');
        return !(age >= 0 && age < 86_400_000);
    }).length;
    return stale === 0 ? result : { ...result, says: `${stale} stale` };
}

export async function last(
    given: Listing,
    context: Context,
    machine: string,
    device: string,
): Promise<Last> {
    const machinefile = await given.file(context, machine);
    const saved = await given.get(context, await given.creation(context, machine));
    const expected =
        machinefile === ''
            ? undefined
            : await given.expected(context, machine, machinefile).catch(() => undefined);
    const known =
        expected !== undefined && saved?.machinefile === machinefile
            ? matching(saved, expected)
            : undefined;
    const rows = known?.rows ?? [];
    return {
        machine,
        device,
        machinefile,
        rows,
        observed: known?.observed ?? {},
        verdict: observedVerdict(known, expected, machinefile, given.clock()),
        ...(known === undefined || rows.length === 0 ? {} : { at: known.at }),
    };
}

// invariant: the overview carries the verdict of a machine only when a check is expected of it. With none there is
// nothing to verify, so there is no verdict to miss.
export async function expectedVerdict(
    given: Listing,
    context: Context,
    machine: string,
): Promise<undefined | Verdict> {
    const { verdict } = await last(given, context, machine, '');
    return [followsNone, expectsNone].includes(verdict.says) ? undefined : verdict;
}

export async function listed(given: Listing, context: Context): Promise<Fleet> {
    const device = await given.device(context);
    const machines: Last[] = [];
    for (const machine of await given.names(context)) {
        machines.push(await last(given, context, machine, device));
    }
    return { at: given.clock().toISOString(), machines };
}
