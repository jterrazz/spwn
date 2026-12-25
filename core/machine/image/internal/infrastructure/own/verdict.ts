import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { answered, changed, doubtOf } from '../../../../../kernel/confirmation/known.ts';
import { identityOf, provedBy } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest, Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Doubt, Doubted, Way } from '../../../contract/documents.ts';
import { buildLeft, occupied, unproved } from '../../../contract/modes.ts';
import { byHand, deleteOf, notOurs, wayOut } from '../../domain/way.ts';
import type { Written } from '../../domain/way.ts';
import { folded } from './found.ts';
import type { ImageRecord } from './record.ts';

// value: whose the guest under a name is: none is there, the one Spwn made, one it did not make and why that is known,
// or one nothing can tell. `other` says its identity was read and differs. The identity is the one it has now, empty when it could not be read, and
// `seen` the mark a person is asked about it by.
export type Verdict =
    | {
          readonly guest: Guest;
          readonly identity: string;
          readonly is: 'doubtful';
          readonly seen: string;
          readonly why: Doubt;
      }
    | {
          readonly guest: Guest;
          readonly identity: string;
          readonly is: 'ours';
          readonly seen: string;
      }
    | {
          readonly guest: Guest;
          readonly is: 'strange';
          readonly other: boolean;
          readonly why: string;
      }
    | { readonly is: 'absent' };

// value: what is kept of the guest under a name: whether a record names it, and that record when it can be read.
export type Kept = {
    readonly record: Pick<ImageRecord, 'cloning' | 'foreign' | 'guest'> | undefined;
    readonly recorded: boolean;
};

// value: why a guest is not Spwn's by the records and its spelling alone, or nothing when only its identity can tell.
function stranger(name: string, guest: Guest, { record, recorded }: Kept): string | undefined {
    if (!recorded || guest.name !== name) {
        return 'no record says Spwn made it';
    }
    const lost = record?.guest === undefined && record?.foreign === true;
    return lost ? 'the one Spwn made was found gone before' : undefined;
}

// value: the mark of a guest as it is now: its identity, or what the hypervisor keeps of it when that cannot be read.
async function markOf(
    context: Context,
    opened: Hypervisor,
    { disk, name }: Guest,
    identity: string,
): Promise<string> {
    const stamp =
        identity === '' ? await opened.stamp?.(context, name).catch(() => undefined) : identity;
    return doubtOf('image', name, stamp ?? '', String(disk));
}

// value: the mark a question is asked with, one of its own when no guest is there, so one made since is another.
export function seenOf(name: string, one: Verdict): string {
    return 'seen' in one ? one.seen : doubtOf('image', name, '');
}

// invariant: a record written just before a clone, on a name that was free, proves the guest that clone left when no
// identity was kept of it. Such a guest was never started, so one that runs is not proved.
function clonedFor(alike: readonly Guest[], { record }: Kept): boolean {
    const [one, ...others] = alike;
    const alone = one !== undefined && others.length === 0;
    return alone && record?.cloning === true && (record.guest ?? '') === '' && !one.running;
}

// invariant: the one place that says whose a guest is, for every route that deletes or replaces one. A name written in
// another case is no guest of Spwn's, and beside such a one nothing is proved. An identity that proves the guest
// outweighs an older mark.
export async function judged(
    context: Context,
    opened: Hypervisor,
    name: string,
    kept: Kept,
): Promise<Verdict> {
    const all = await opened.guests(context);
    const alike = all.filter((one) => folded(one.name) === name);
    const guest = alike.find((one) => one.name === name) ?? alike[0];
    if (guest === undefined) {
        return { is: 'absent' };
    }
    const why = stranger(name, guest, kept);
    if (why !== undefined) {
        return { guest, is: 'strange', other: false, why };
    }
    const was = kept.record?.guest ?? '';
    const identity = alike.length === 1 ? await identityOf(opened, context, name) : '';
    const proof = provedBy(was, identity);
    if (proof === 'other') {
        return { guest, is: 'strange', other: true, why: 'it is not the one Spwn made' };
    }
    const seen = await markOf(context, opened, guest, identity);
    if (proof === 'same' || clonedFor(alike, kept)) {
        return { guest, identity, is: 'ours', seen };
    }
    const unkept = kept.record !== undefined && was === '';
    return { guest, identity, is: 'doubtful', seen, why: unkept ? 'unkept' : 'unread' };
}

// value: why nothing can tell whose a guest is, as a person reads it before saying it may go.
const doubts: Readonly<Record<Doubt, string>> = {
    unkept: 'Spwn kept no identity of the guest it made there',
    unread: 'Spwn could not compare it with the guest it made there',
};

// value: what a row says of a guest nothing can tell, by the mark its refusal then carries; nothing of any other.
export function doubtedOf(one: Verdict): Doubted {
    return one.is === 'doubtful' ? { doubt: one.seen, unproved: one.why } : {};
}

// value: the refusal of a doubtful guest until a person types its name for that very guest. It holds no command, so a
// script has none to copy.
export function asks(name: string, one: Verdict & { readonly is: 'doubtful' }): Error {
    const { disk, running } = one.guest;
    const runs = running ? ' It runs now, and would be stopped.' : '';
    return unproved.asking(
        `${name}: ${doubts[one.why]}, so the guest ${name} may not be Spwn's.${runs} It would go for good with its disk of ${disk} GB`,
        one.seen,
    );
}

// invariant: a guest that is not Spwn's is never removed, whatever is typed.
export function known(name: string, one: Verdict): void {
    if (one.is === 'strange') {
        throw occupied.of(`${name}: a guest of that name is there, and ${one.why}`, byHand(name));
    }
}

// invariant: a doubtful guest is removed only once its name was typed for that very guest: one swapped since the
// question has another mark, and is asked about again.
export function allowed(context: Context, name: string, one: Verdict): void {
    known(name, one);
    const word = answered(context, name);
    if (one.is === 'doubtful' && word !== one.seen) {
        throw asks(name, one);
    }
    if (one.is === 'ours' && word !== '' && word !== one.seen) {
        throw changed.asking(name, one.seen);
    }
}

// value: the refusal of an image whose build guest or whose copy is not proved, with what frees that name.
export function blocked(said: string, guest: string, one: Verdict): Error {
    if (one.is === 'doubtful') {
        return buildLeft.of(
            `${said}, and ${doubts[one.why]}`,
            `\`${deleteOf(guest)}\` at a terminal, if nothing of yours is in that guest`,
        );
    }
    return buildLeft.of(
        `${said}, and ${one.is === 'strange' ? one.why : 'it was gone a moment ago'}`,
        byHand(guest),
    );
}

// value: the way out of a guest an interrupted build or update left, by whose it is, and the act to take after it.
export function outOf(guest: string, one: Verdict, next?: Way): Written {
    const way = { act: 'delete', image: guest } as const;
    return one.is === 'strange'
        ? notOurs(guest, next)
        : wayOut({ doubted: doubtedOf(one), next, way });
}
