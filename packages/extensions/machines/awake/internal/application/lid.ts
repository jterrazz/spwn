import { program } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { lidNotHeld, lidRefused } from '../../contract/awake.ts';

// value: the record of the lid of a machine, its last word alone: whether a hold of the lid may still be set, written
// before the lid is held and again once it sleeps again.
export const lid = 'lid';

export const lidHeld = '{"held":true}';
const lidFree = '{"held":false}';

// value: what the record of the lid still owes: a lid that may be held is let sleep by nobody once it is gone. Any
// other word is not read.
export function lidOwed(document: string): string | undefined {
    if (document === lidFree) {
        return undefined;
    }
    if (document !== lidHeld) {
        throw new TypeError('no word of the lid this build writes');
    }
    return `the Mac may still not sleep when its lid closes (\`${program} awake off\` lets it)`;
}

// value: the plans of admin steps the extension declares, which the engine alone runs, each asked and given back on
// its own: the one that holds the lid, and the one that lets it sleep again.
export const holdLid = 'hold-lid';
export const freeLid = 'free-lid';

// value: what an act threw, or nothing when it ended.
export async function attempt(act: () => Promise<void>): Promise<Error | undefined> {
    try {
        await act();
        return undefined;
    } catch (error) {
        return error instanceof Error ? error : new Error(String(error));
    }
}

// value: the errors of two acts as one, as Go joins them: each on a line of its own, none when neither failed.
function joined(...errors: readonly (Error | undefined)[]): Error | undefined {
    const held = errors.filter((one) => one !== undefined);
    return held.length === 0 ? undefined : new Error(held.map((one) => one.message).join('\n'));
}

// value: a plan of root run, then ended whatever it answered, as one error or none.
async function ranThenEnded(
    context: Context,
    plan: Awaited<ReturnType<Machine['root']>>,
): Promise<Error | undefined> {
    const failing = await attempt(async () => {
        await plan.run(context);
    });
    const ending = await attempt(async () => {
        await plan.end(context);
    });
    return joined(failing, ending);
}

// invariant: the lid sleeps again through its own plan, asked of the owner on its own, since no authorization
// outlives the plan it was given for; the record is cleared only once the plan ran and gave its authorization back.
export async function letLid(context: Context, machine: Machine): Promise<void> {
    let plan: Awaited<ReturnType<Machine['root']>>;
    try {
        plan = await machine.root(context, freeLid);
    } catch (error) {
        throw lidRefused.because(machine.name(), error);
    }
    const failed = await ranThenEnded(context, plan);
    if (failed !== undefined) {
        throw lidNotHeld.because(machine.name(), failed);
    }
    await machine.remember(context, lid, lidFree);
}

// invariant: the engine runs the plan that holds the lid and gives its authorization back at once, so no plan holds
// root while the keep-awake lasts; the record that the lid may be held is written before the step runs, so an
// engine killed while it holds leaves it said. A step that fails lets the lid sleep again through its own plan,
// and the keep-awake is refused, nothing held.
export async function holdTheLid(context: Context, machine: Machine, said: string): Promise<void> {
    let plan: Awaited<ReturnType<Machine['root']>>;
    try {
        plan = await machine.root(context, holdLid);
    } catch (error) {
        throw lidRefused.because(said, error);
    }
    const unsaid = await attempt(async () => {
        await machine.remember(context, lid, lidHeld);
    });
    if (unsaid !== undefined) {
        await attempt(async () => {
            await plan.end(context);
        });
        throw lidNotHeld.because(said, unsaid);
    }
    const failed = await ranThenEnded(context, plan);
    if (failed !== undefined) {
        await attempt(async () => {
            await letLid(context, machine);
        });
        throw lidNotHeld.because(said, failed);
    }
}
