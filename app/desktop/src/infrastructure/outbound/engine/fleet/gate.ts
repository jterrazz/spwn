import { ENGINE_ACTS } from '../../../../application/fleet/commands.ts';
import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { DEADLINE } from '../deadline.ts';
import { whileVisible } from '../visible.ts';
import type { Link } from '../watched.ts';
import { withoutGuests } from './placed.ts';
import type { Known, Seen } from './placed.ts';
import { wiredOf } from './wired.ts';

// value: the acts that always name a guest, asked about by their name alone.
const GUEST_ACTS: ReadonlySet<string> = new Set([
    'accounts.sign-in',
    'machinefile.follow',
    'machines.delete',
    'machines.keep',
    'machines.restart',
    'machines.start',
    'machines.stop',
]);

// value: which acts are open: `acting`, what is known that an act may name now; `built`, whether an act can be asked;
// value: `held`, whether a call names a guest of a list not read again; `fresh`, once the list was read again, false
// value: when it did not come back in the time of a read.
type Gate = {
    readonly acting: () => Known;
    readonly built: Fleet['built'];
    readonly fresh: () => Promise<boolean>;
    readonly held: (call: Call) => boolean;
};

// invariant: while the list is read again, keeps failing or the window is hidden, only the acts that name a guest are
// invariant: held; every other act stays open.
export function gateOf(link: Link, known: Seen, devices: Fleet['devices']): Gate {
    const stale = (): boolean => known.pending || link.visibility?.current() === false;
    const acting = (): Known => (stale() ? withoutGuests(known) : known);
    const fresh = async (): Promise<boolean> => {
        const { promise, resolve } = Promise.withResolvers<boolean>();
        // invariant: a hidden window reads nothing, so its wait has no limit. The limit starts again once it is seen.
        const late = whileVisible(link.visibility, () =>
            link.timer.after(DEADLINE, () => {
                resolve(false);
            }),
        );
        const stop = devices(() => {
            if (known.devices !== undefined && !stale()) {
                resolve(true);
            }
        });
        try {
            return await promise;
        } finally {
            late();
            stop();
        }
    };
    return {
        acting,
        fresh,
        built: (name, call) =>
            call === undefined
                ? ENGINE_ACTS.has(name) && !(stale() && GUEST_ACTS.has(name))
                : wiredOf(call, acting()) !== undefined,
        held: (call) => wiredOf(call, acting()) === undefined && wiredOf(call, known) !== undefined,
    };
}
