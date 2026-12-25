import { exclusiveMaintenance } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Written } from '../../domain/way.ts';
import type { Handed, Unfinished } from './build.ts';
import { judged, outOf } from './verdict.ts';
import type { Verdict } from './verdict.ts';

// value: what this engine alone knows of the build guests: the ones it builds in now, and the ones it tried to remove
// and could not.
export type Underway = { readonly building: Set<string>; readonly stuck: Set<string> };

export function underway(): { readonly underway: Underway } {
    return { underway: { building: new Set(), stuck: new Set() } };
}

// value: what is read to say which build guests an engine that died left, and to take one away.
export type Leaving = Partial<Pick<Handed, 'underway' | 'unfinished' | 'unmark'>> & {
    readonly open: (context: Context) => Promise<Hypervisor>;
};

// value: a guest a build was cut in: whether it is still the one the build made, by the identity it bears, empty when
// its clone was cut before it was given one, and whether it runs.
export type Left = Unfinished & {
    readonly ours: boolean;
    readonly running: boolean;
    readonly verdict: Verdict;
};

// invariant: a build this engine runs now is never one left. A record whose guest is not there leaves nothing.
export async function leftOf(context: Context, at: Leaving): Promise<readonly Left[]> {
    const rows = (await at.unfinished?.(context)) ?? [];
    const cut = rows.filter((row) => at.underway?.building.has(row.guest) !== true);
    if (cut.length === 0) {
        return [];
    }
    const opened = await at.open(context);
    const left: Left[] = [];
    for (const row of cut) {
        const { cloning = false, identity: guest } = row;
        const kept = { record: { cloning, guest }, recorded: true };
        const verdict = await judged(context, opened, row.guest, kept);
        if (verdict.is !== 'absent') {
            const { running } = verdict.guest;
            const ours = verdict.is === 'ours';
            const identity = ours ? verdict.identity : guest;
            left.push({ ...row, identity, ours, running, verdict });
        }
    }
    return left;
}

// invariant: every act names the identity too, where the guest was given one, so a guest that took the name meanwhile is refused by the hypervisor.
export async function taken(context: Context, at: Leaving, one: Left): Promise<void> {
    if (!one.ours || at.unmark === undefined) {
        throw new Error(`${one.guest} cannot be proved to be the guest Spwn built in.`);
    }
    const opened = await at.open(context);
    const identity = one.identity === '' ? undefined : one.identity;
    if (one.running) {
        await opened.stop(context, one.guest, identity);
    }
    await opened.delete(context, one.guest, identity);
    await at.unmark(context, one.guest);
    at.underway?.stuck.delete(one.guest);
}

async function eachTaken(
    context: Context,
    at: Leaving,
    tell: (said: string) => void,
): Promise<void> {
    const failed: string[] = [];
    const left = await leftOf(context, at);
    for (const one of left.filter(({ ours }) => ours)) {
        try {
            await taken(context, at, one);
            tell(`${one.guest}, left by an interrupted image build, was removed`);
        } catch (error) {
            if (!context.signal.aborted) {
                at.underway?.stuck.add(one.guest);
            }
            failed.push(error instanceof Error ? error.message : String(error));
        }
    }
    if (failed.length > 0) {
        throw new Error(failed.join(' '));
    }
}

// invariant: the guests an engine that died was building in are removed under the turn and the images whole, so no act
// of this engine holds one, and the lock of its place says no other engine of its channel lives. One it cannot prove is
// never touched. It answers false when something else holds the keys now, and is asked again then.
export async function settled(
    context: Context,
    at: Leaving,
    tell: (said: string) => void,
): Promise<boolean> {
    const left = await leftOf(context, at);
    if (!left.some(({ ours }) => ours)) {
        return true;
    }
    const release = exclusiveMaintenance(context);
    if (release === undefined) {
        return false;
    }
    try {
        await eachTaken(context, at, tell);
    } finally {
        release();
    }
    return true;
}

// value: what a build or an update left, as it is said to the owner: the name of the image or of the guest, and the way
// out.
export type Remains = Written & {
    readonly name: string;
    readonly says: string;
    readonly source: string;
    readonly urgent: boolean;
};

function said({ base, guest, ours, verdict }: Left, stuck: boolean): Remains {
    return {
        name: guest,
        says: ours
            ? `An interrupted image build left the guest ${guest}, and Spwn could not remove it.`
            : `An interrupted image build may have left the guest ${guest}. Spwn cannot prove it made it, so it left it alone.`,
        source: base,
        urgent: !ours || stuck,
        ...outOf(guest, verdict),
    };
}

// invariant: a guest that is about to be removed is no need. One Spwn cannot prove, or could not remove, is urgent.
export async function buildsLeft(context: Context, at: Leaving): Promise<readonly Remains[]> {
    const left = await leftOf(context, at);
    return left.map((one) => said(one, at.underway?.stuck.has(one.guest) === true));
}
