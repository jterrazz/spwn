import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { verified } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Receipt } from '../../../../hypervisor/contract/hypervisor.ts';
import { leftIn } from '../../../../hypervisor/contract/left.ts';
import { unpinned as guestUnpinned } from '../../../../hypervisor/contract/modes.ts';
import { imagePath } from '../../../../machinefile/contract/machinefile.ts';
import { buildFailed, unpinned } from '../../../contract/modes.ts';
import { deleteOf } from '../../domain/way.ts';
import type { Building } from './build.ts';
import { dropped } from './record.ts';
import { attempt, is, joined, uncancelled } from './undo.ts';

// value: the original guest and image stay open until the build has finished or rollback is complete.
export type Active = Building & {
    guest?: Receipt | undefined;
    image?: Receipt;
    recorded: boolean;
    removed: boolean;
    unmarked?: boolean;
};

async function unmade(
    building: Active,
    undo: Context,
    { cause, why }: { readonly cause: unknown; readonly why: unknown },
): Promise<unknown> {
    const { at, book, image, opened, recipe } = building;
    let said = why;
    let stands = image ? undefined : leftIn(cause)?.identity;
    if (image) {
        const left = await attempt(opened.delete(undo, at, image));
        if (left !== undefined) {
            stands = image.identity;
            said = buildFailed.because(
                `${recipe.name}: check the image guest manually`,
                joined(why, left),
            );
        }
    }
    return joined(said, await attempt(dropped(undo, book, at, stands)));
}

// invariant: a build guest its clone left keeps its record, with the identity it was given if it was given one.
async function benchDropped(building: Active, undo: Context, cause: unknown): Promise<void> {
    const { guest, handed, opened, recipe } = building;
    const name = recipe.guest();
    const left = guest ? undefined : leftIn(cause);
    if (left !== undefined) {
        if (left.identity !== '') {
            await handed.prove?.(undo, name, left.identity);
        }
        throw left;
    }
    if (!guest || building.removed) {
        return;
    }
    const standing = await verified(opened, undo, name, { receipt: guest });
    if (standing.running) {
        await opened.stop(undo, name, guest);
    }
    await opened.delete(undo, name, guest);
}

// invariant: no guest is removed here on its record alone. A build guest that could not be removed keeps its record,
// which lets the next build, or a delete, take it away. A guest already removed is never sought again during rollback.
async function undone(
    building: Active,
    failed: { readonly cause: unknown; readonly step: string },
): Promise<unknown> {
    const { cause, step } = failed;
    const { context, handed, recipe } = building;
    const undo = uncancelled(context);
    const guest = recipe.guest();
    let why: unknown = is(cause, guestUnpinned)
        ? unpinned.because(`${imagePath(recipe.machinefile)}: ${recipe.base}`, cause)
        : buildFailed.because(`${recipe.name}: ${step}`, cause);
    if (building.recorded) {
        why = await unmade(building, undo, { cause, why });
    }
    const gone = await attempt(benchDropped(building, undo, cause));
    if (gone !== undefined) {
        handed.underway?.stuck.add(guest);
        const left = leftIn(gone);
        const way =
            left?.identity === ''
                ? `Nothing proves it is Spwn's, so it stays until you run \`${deleteOf(guest)}\` at a terminal and type its name`
                : "Its record was kept, so the next build removes it once it is proved to be Spwn's";
        return buildFailed.because(
            `${recipe.name}: ${guest} may still be there. ${way}`,
            leftIn(cause) === gone ? why : joined(why, gone),
        );
    }
    return building.unmarked === true
        ? why
        : joined(why, await attempt(handed.unmark(undo, guest)));
}

// value: one step of a build, which undoes the build and throws when it fails, or when the build ended before it.
export async function stepped(
    building: Active,
    step: string,
    act: () => Promise<void>,
): Promise<void> {
    const { signal } = building.context;
    const cause = signal.aborted
        ? new Error('the build was cancelled before this step')
        : await attempt(act());
    if (cause !== undefined) {
        throw await undone(building, { cause, step });
    }
}
