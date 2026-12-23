import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Device, MachineMachinefile } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import { shared } from '../visible.ts';
import type { Link } from '../watched.ts';
import type { Known } from './placed.ts';
import { machinefileFollowed } from './planned.ts';
import { renewed } from './renewed.ts';

type File = MachineMachinefile;
type Last = Extract<Read<File>, { kind: 'read' }>;

const ASLEEP = 'It is not running. Start it to read what it holds.';

function restsIn({ devices }: Known, machine: string): boolean {
    const here = devices?.find((one) => one.local);
    const found = (servedOf(here?.machines) ?? []).find((one) => one.id === machine);
    return found !== undefined && found.power !== 'running';
}

// invariant: a plan answered before is never offered again: only the answer that comes next can be applied.
function agedOf({ at, value }: Last): Last {
    const { plan: _, ...rest } = value;
    return { at, kept: true, kind: 'read', value: rest };
}

const again = (aged: Last, refresh: Pending): Last => ({
    ...aged,
    refresh: refresh.kind === 'waiting' ? { ...refresh, acting: 'Reading it again.' } : refresh,
});

// invariant: a Machinefile is read live on the machine, so it is asked only for one somebody opened, only while that
// invariant: machine is known to run, and once for all who draw it. While it is asked, or while the machine rests, the last
// invariant: answer stays with its age.
export function machinefilesOf(
    link: Link,
    known: Known,
    from: {
        readonly devices: Follow<readonly Device[]>;
        readonly local: (id: string) => boolean;
    },
): Fleet['machinefile'] {
    const held = new Map<string, Follow<File>>();
    const reading = (machine: string): Follow<File> => {
        let last: Last | undefined;
        const asked: Follow<File> = (heard) => {
            const aged = last === undefined ? undefined : agedOf(last);
            return machinefileFollowed(
                link,
                machine,
                from.local,
            )((read) => {
                last = read.kind === 'read' ? read : last;
                heard(aged === undefined || read.kind === 'read' ? read : again(aged, read));
            });
        };
        const rested: Follow<File> = (heard) => {
            heard(last === undefined ? { kind: 'unread', said: ASLEEP } : agedOf(last));
            return () => undefined;
        };
        return (heard) => {
            let rests: boolean | undefined;
            let stop: (() => void) | undefined;
            const off = from.devices((read) => {
                if (read.kind !== 'read') {
                    heard(last === undefined ? read : agedOf(last));
                    return;
                }
                const now = restsIn(known, machine);
                if (now !== rests) {
                    rests = now;
                    stop?.();
                    stop = (now ? rested : asked)(heard);
                }
            });
            return () => {
                off();
                stop?.();
            };
        };
    };
    const followOf = (machine: string): Follow<File> => {
        const follow = held.get(machine) ?? shared(renewed(link, reading(machine)));
        held.set(machine, follow);
        return follow;
    };
    return (machine) => (heard) => followOf(machine)(heard);
}
