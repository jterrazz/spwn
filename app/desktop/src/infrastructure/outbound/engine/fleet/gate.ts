import { ENGINE_ACTS } from '../../../../application/fleet/commands.ts';
import type { Fleet, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { unreadAgain } from '../../../../application/fleet/read.ts';
import { list } from '../../../../application/fleet/viewed.ts';
import { DEADLINE } from '../deadline.ts';
import { whileVisible } from '../visible.ts';
import type { Link } from '../watched.ts';
import type { Doing } from './doing.ts';
import { goneOf, powerOf, seatOf, shownAs, withoutGuests } from './placed.ts';
import type { Known, Seen } from './placed.ts';
import { wiredOf } from './wired.ts';

// value: which acts are open: `acting`, what is known that an act may name now; `built`, whether an act can be asked;
// value: `held`, whether a call names a guest of a list not read again; `fresh`, once the list was read again, false
// value: when it did not come back in the time of a read; `gone`, why a call names nothing of the list as it is; `ready`,
// value: why it cannot be asked on the list read again.
type Gate = {
    readonly acting: () => Known;
    readonly built: Fleet['built'];
    readonly fresh: () => Promise<boolean>;
    readonly held: (call: Call) => boolean;
    readonly gone: (call: Call) => Refused | undefined;
    readonly ready: (call: Call) => Promise<Refused | undefined>;
};

type Refused = Extract<Ran, { kind: 'refused' }>;

// value: the power in which an act on one machine is no longer offered.
const POWERS: Readonly<Record<string, string>> = {
    'machines.restart': 'stopped',
    'machines.start': 'running',
    'machines.stop': 'stopped',
};

const refused = (said: string): Refused => ({ kind: 'refused', said });

// invariant: an act on a machine no device lists, or whose power it no longer changes, is refused in words.
function refusedOn(call: Call, known: Known, named: string | undefined): Refused | undefined {
    const gone = goneOf(call, known);
    if (gone !== undefined) {
        return refused(
            `This Mac does not list ${named ?? gone}. It may have been renamed or deleted. Nothing was sent.`,
        );
    }
    const only = targetOf(call);
    const power = only === undefined ? undefined : powerOf(known, only);
    return power !== undefined && POWERS[call.name] === power
        ? refused(`${named ?? 'It'} is already ${power}. Nothing was sent.`)
        : undefined;
}

const namedIn = (call: Call, known: Known) => shownAs(known, targetOf(call) ?? '');

// value: the one machine a call names, or none when it names several.
function targetOf(call: Call): string | undefined {
    const names = list(call, seatOf(call.name) ?? '');
    return names.length === 1 ? names[0] : undefined;
}

// value: whether the devices were read again, waited for no longer than a read lasts.
async function freshOf(
    link: Link,
    devices: Fleet['devices'],
    isTrue: () => boolean,
): Promise<boolean> {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    // invariant: a hidden window reads nothing, so its wait has no limit. The limit starts again once it is seen.
    const late = whileVisible(link.visibility, () =>
        link.timer.after(DEADLINE, () => {
            resolve(false);
        }),
    );
    let pushed = false;
    const stop = devices((read) => {
        const why = read.kind === 'read' ? read.refresh : read;
        if (isTrue()) {
            resolve(true);
        } else if (why?.kind === 'unread' && why.call === undefined) {
            // invariant: a list already known to fail is asked once more at the press, and its answer is final.
            if (pushed) {
                resolve(false);
            } else {
                pushed = true;
                queueMicrotask(() => {
                    why.retry?.();
                });
            }
        }
    });
    try {
        return await promise;
    } finally {
        late();
        stop();
    }
}

// invariant: while the list is read again, keeps failing or the window is hidden, an act that names a guest waits for it:
// invariant: it is asked, and sent, only if the machine is still there and the act still offered. Any other act goes.
export function gateOf(
    link: Link,
    known: Seen,
    { devices, doing }: { readonly devices: Fleet['devices']; readonly doing: Doing },
): Gate {
    const stale = (): boolean => known.pending || link.visibility?.current() === false;
    const acting = (): Known => (stale() ? withoutGuests(known) : known);
    const fresh = async (): Promise<boolean> =>
        await freshOf(link, devices, () => known.devices !== undefined && !stale());
    const held = (call: Call): boolean =>
        wiredOf(call, acting()) === undefined && wiredOf(call, known) !== undefined;
    const gone = (call: Call): Refused | undefined =>
        goneOf(call, known) === undefined
            ? undefined
            : refusedOn(call, known, namedIn(call, known));
    return {
        acting,
        fresh,
        built: (name, call) =>
            call === undefined ? ENGINE_ACTS.has(name) : wiredOf(call, known) !== undefined,
        gone,
        held,
        ready: async (call) => {
            if (!held(call)) {
                return gone(call);
            }
            const named = namedIn(call, known);
            const word = doing.check(call);
            const read = await fresh();
            word.over();
            return read
                ? refusedOn(call, known, named)
                : { kind: 'refused', old: true, said: unreadAgain('machines', 'was done') };
        },
    };
}
