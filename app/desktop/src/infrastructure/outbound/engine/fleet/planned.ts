import type { MachineMachinefile, Plan } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { Follow } from '../../../../application/fleet/read.ts';
import type { Link, Told } from '../watched.ts';
import { heardAt, unreadOf, whenAvailable } from './asked.ts';
import { machinefileOf, planOf } from './documents.ts';
import { aloneOf, partsOf } from './parts.ts';
import { rowsOf } from './rows.ts';

// value: the plan with what each step is for, so its question is asked in plain words.
function plannedOf(read: Told, file: MachineMachinefile): Plan | undefined {
    const plan = read.kind === 'answer' ? planOf(read.answer) : undefined;
    return plan === undefined || read.kind !== 'answer'
        ? undefined
        : {
              ...plan,
              ...aloneOf(read.answer),
              holds: { file: servedOf(file.file), parts: partsOf(read.answer) },
          };
}

function fileOf(told: Told, machine: string, at: number): MachineMachinefile | undefined {
    const file = told.kind === 'answer' ? machinefileOf(machine, told.answer) : undefined;
    return file === undefined || told.kind !== 'answer'
        ? undefined
        : { ...file, ...rowsOf(told.answer, at) };
}

function available(
    machine: string,
    local: (id: string) => boolean,
    heard: Parameters<Follow<MachineMachinefile>>[0],
): boolean {
    if (local(machine)) {
        return true;
    }
    heard({
        kind: 'unread',
        said: 'Machinefiles are available only on This Mac and its local guests.',
    });
    return false;
}

// invariant: a machine's Machinefile is read once per subscription, never in a loop: machinefile.list first, then, for
// a file the machine follows and the engine did not refuse, the plan an apply would run, served beside it. The plan
// is kept nowhere else: an apply is handed the digest of the plan its confirmation drew, from the view it was said from.
export function machinefileFollowed(
    link: Link,
    machine: string,
    local: (id: string) => boolean,
): Follow<MachineMachinefile> {
    return (heard) => {
        const ready = () => available(machine, local, heard);
        let planned: (() => void) | undefined;
        const listed = whenAvailable(
            link,
            { call: 'machinefile.list', input: { machine }, word: {} },
            (told) => {
                const at = heardAt(link);
                const value = fileOf(told, machine, at);
                if (value === undefined) {
                    heard({ kind: 'unread', said: unreadOf(told, 'a Machinefile') });
                    return;
                }
                const listedFile = { at, kept: false, kind: 'read', value } as const;
                heard(listedFile);
                if (value.refused !== undefined || value.follows === false) {
                    return;
                }
                planned = whenAvailable(
                    link,
                    { call: 'machinefile.plan', input: { machine }, word: {} },
                    (read) => {
                        const plan = plannedOf(read, value);
                        if (plan === undefined) {
                            heard(listedFile);
                            return;
                        }
                        heard({
                            at: heardAt(link),
                            kept: false,
                            kind: 'read',
                            value: { ...value, plan },
                        });
                    },
                    {
                        // invariant: the page of the machine says this wait where its plan stands.
                        coming: (says) => {
                            const refresh = { acting: `${says}.`, kind: 'waiting' } as const;
                            heard({ ...listedFile, refresh });
                        },
                        ready,
                        report: (read) => {
                            heard({ ...listedFile, refresh: read });
                        },
                    },
                );
            },
            { report: heard, ready },
        );
        return () => {
            listed();
            planned?.();
        };
    };
}
