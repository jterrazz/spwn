import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type { Device, MachineMachinefile, Operation } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import { shared } from '../visible.ts';
import { placedOf } from './placed.ts';
import type { Known } from './placed.ts';
import { machinefileFollowed } from './planned.ts';
import type { Reading } from './planned.ts';
import { settledBy } from './settled.ts';

type File = MachineMachinefile;
type Last = Extract<Read<File>, { kind: 'read' }>;

const ASLEEP = 'It is not running. Start it to read what it holds.';

const ELSEWHERE = 'Machinefiles are available only on This Mac and its local guests.';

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

const gone: Follow<File> = (heard) => {
    heard({ kind: 'unread', said: ELSEWHERE });
    return () => undefined;
};

// value: the Machinefile of one machine while it runs, and its last answer while it rests.
function restingOf(reading: Reading, machine: string) {
    let last: Last | undefined;
    const asked: Follow<File> = (heard) => {
        const aged = last === undefined ? undefined : agedOf(last);
        return machinefileFollowed(
            reading,
            machine,
        )((read) => {
            if (read.kind === 'read') {
                last = read;
                heard(read.kept && read.refresh ? again(agedOf(read), read.refresh) : read);
            } else {
                heard(aged === undefined ? read : again(aged, read));
            }
        });
    };
    const rested: Follow<File> = (heard) => {
        heard(last === undefined ? { kind: 'unread', said: ASLEEP } : agedOf(last));
        return () => undefined;
    };
    return { asked, held: () => last, rested };
}

// invariant: a Machinefile is read live on the machine, so it is watched only for one somebody opened, only while that
// invariant: machine is known to run, and once for all who draw it. While it is asked, or while the machine rests, the last
// invariant: answer stays with its age.
export function machinefilesOf(
    reading: Reading,
    known: Known,
    from: {
        readonly devices: Follow<readonly Device[]>;
        readonly local: (id: string) => boolean;
        readonly operations: Follow<readonly Operation[]>;
    },
): Fleet['machinefile'] {
    const held = new Map<string, Follow<File>>();
    const followed = (machine: string): Follow<File> => {
        const { asked, held: lastOf, rested } = restingOf(reading, machine);
        const whereOf = (): Follow<File> => {
            if (!from.local(machine)) {
                return gone;
            }
            return restsIn(known, machine) ? rested : asked;
        };
        return (heard) => {
            let where: Follow<File> | undefined;
            let stop: (() => void) | undefined;
            const off = from.devices((read) => {
                if (read.kind !== 'read') {
                    const last = lastOf();
                    heard(last === undefined ? read : agedOf(last));
                    return;
                }
                const now = whereOf();
                if (now !== where) {
                    where = now;
                    stop?.();
                    stop = now(heard);
                }
            });
            return () => {
                off();
                stop?.();
            };
        };
    };
    return (machine) => (heard) => {
        const follow =
            held.get(machine) ??
            shared(
                settledBy(
                    followed(machine),
                    from.operations,
                    () => placedOf(known, machine)?.names ?? [],
                ),
            );
        held.set(machine, follow);
        return follow(heard);
    };
}
