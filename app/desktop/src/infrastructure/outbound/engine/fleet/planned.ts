import type { MachineMachinefile } from '../../../../application/fleet/model.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import { heardOnce } from '../watched.ts';
import type { Link } from '../watched.ts';
import type { Seen } from './acted.ts';
import { heardAt, unreadOf } from './asked.ts';
import { machinefileOf, planOf } from './documents.ts';

// invariant: a machine's Machinefile is read once per subscription, never in a loop: machinefile.list first, then, for
// a file the machine follows and the engine did not refuse, the plan an apply would run, served beside it; the digest
// of that plan is kept for the apply only while this read serves it.
export function machinefileFollowed(
    link: Link,
    seen: Seen,
    machine: string,
): Follow<MachineMachinefile> {
    return (heard) => {
        let planned: (() => void) | undefined;
        seen.delete(machine);
        heard({ kind: 'waiting' });
        const listed = heardOnce(
            link.transport,
            { call: 'machinefile.list', input: { machine }, word: {} },
            (told) => {
                const value =
                    told.kind === 'answer' ? machinefileOf(machine, told.answer) : undefined;
                if (value === undefined) {
                    heard({ kind: 'unread', said: unreadOf(told, 'a Machinefile') });
                    return;
                }
                heard({ at: heardAt(link), kept: false, kind: 'read', value });
                if (value.refused !== undefined) {
                    return;
                }
                planned = heardOnce(
                    link.transport,
                    { call: 'machinefile.plan', input: { machine }, word: {} },
                    (read) => {
                        const plan = read.kind === 'answer' ? planOf(read.answer) : undefined;
                        if (plan === undefined) {
                            return;
                        }
                        seen.set(machine, plan.digest);
                        heard({
                            at: heardAt(link),
                            kept: false,
                            kind: 'read',
                            value: { ...value, plan },
                        });
                    },
                );
            },
        );
        return () => {
            listed();
            planned?.();
        };
    };
}
