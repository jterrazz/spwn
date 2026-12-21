import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { verdictOf } from '../../../overview/contract/rows.ts';
import type { Judged } from '../../../overview/contract/rows.ts';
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
        const combined = merged(current, answer, machinefile, only);
        return expected === undefined ? combined : matching(combined, expected);
    });
    return answer;
}

async function last(
    given: Listing,
    context: Context,
    machine: string,
    device: string,
): Promise<Last> {
    const machinefile = await given.file(context, machine);
    const saved = await given.get(context, await given.creation(context, machine));
    let known: Saved | undefined;
    if (saved?.machinefile === machinefile) {
        const expected = await given.expected(context, machine, machinefile).catch(() => undefined);
        if (expected !== undefined) {
            known = matching(saved, expected);
        }
    }
    const rows = known?.rows ?? [];
    return {
        machine,
        device,
        machinefile,
        rows,
        observed: known?.observed ?? {},
        verdict: verdictOf(rows),
        ...(known === undefined || rows.length === 0 ? {} : { at: known.at }),
    };
}

export async function listed(given: Listing, context: Context): Promise<Fleet> {
    const device = await given.device(context);
    const machines: Last[] = [];
    for (const machine of await given.names(context)) {
        machines.push(await last(given, context, machine, device));
    }
    return { at: given.clock().toISOString(), machines };
}
