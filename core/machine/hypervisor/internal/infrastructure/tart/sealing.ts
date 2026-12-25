import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Installed, State } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { agreed, sealed } from './installed.ts';

// value: the check that the program, as it was just found at its place, has the bytes summed at install.
export type Sealed = (context: Context, found: Installed) => Promise<void>;

// value: how long a sum is held at most, and how old the last change of the program is before its sum is held, both in
// milliseconds: a disk may date two changes a few milliseconds apart with one time.
const day = 24 * 60 * 60 * 1000;
const settled = 2000;

// value: a sum taken of the program: the sum, when it was taken, and the program's state as it was found before.
type Held = { readonly at: number; readonly state: State; readonly sum: string };

// invariant: one sum of the program is taken at a time, and a run waits for one begun after it asked, so no run is held to
// bytes read before it: the runs asked while a sum is taken share the next. A window asks as many runs as there are
// machines at once, and a sum for each read the program as many times over, together.
// A sum is of every run that waits for it, so the one that asked for it first and leaves never ends it for the others.
function inTurn(take: Sealed): Sealed {
    let taken: Promise<void> | undefined;
    let next: Promise<void> | undefined;
    const begun = async (context: Context, found: Installed): Promise<void> => {
        const alone = { signal: new AbortController().signal, values: context.values };
        const mine = take(alone, found);
        taken = mine;
        try {
            await mine;
        } finally {
            taken = taken === mine ? undefined : taken;
        }
    };
    const after = async (
        context: Context,
        found: Installed,
        before: Promise<void>,
    ): Promise<void> => {
        await before.catch(() => undefined);
        next = undefined;
        await begun(context, found);
    };
    return async (context, found) => {
        next ??= taken === undefined ? undefined : after(context, found, taken);
        await (next ?? begun(context, found));
    };
}

// invariant: the bytes of the program are summed at the start of the engine, each time its length or either of its times
// moved, and at least once a day by its clock. In between a run is held to the sum of the bytes of that state: no write, no other
// file, no new name and no mode set leaves the time of its last change as it was, which no account can set. Its state
// is the one found before its bytes were read, so a change made while they are read is summed again at the next run. A
// program that changed a moment ago, one dated later than now, or one whose times the system does not say, is
// summed at each run. The sum recorded at install is read before every run.
export function sealing(files: Files, now: () => number): Sealed {
    let held: Held | undefined;
    const sum = inTurn(async (context, { state }) => {
        held = undefined;
        const at = now();
        const taken = await sealed(context, files);
        const age = state === undefined ? 0 : at - Number(state.file / 1_000_000n);
        held = state !== undefined && age >= settled ? { at, state, sum: taken } : undefined;
    });
    const holds = ({ at, state }: Held, found: Installed): boolean => {
        const since = now() - at;
        return (
            since >= 0 &&
            since < day &&
            found.state?.size === state.size &&
            found.state.bytes === state.bytes &&
            found.state.file === state.file
        );
    };
    return async (context, found) => {
        if (held !== undefined && holds(held, found)) {
            await agreed(context, files, held.sum);
            return;
        }
        await sum(context, found);
    };
}
