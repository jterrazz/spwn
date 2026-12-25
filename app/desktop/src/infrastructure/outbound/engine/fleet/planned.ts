import type { MachineMachinefile, Plan } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import type { Store } from '../store.ts';
import type { Link, Told } from '../watched.ts';
import { whenAvailable } from './asked.ts';
import { machinefileOf, planOf } from './documents.ts';
import { aloneOf, partsOf } from './parts.ts';
import { rowsOf } from './rows.ts';
import { unreadOf } from '../unread.ts';

type File = MachineMachinefile;
type Last = Extract<Read<File>, { kind: 'read' }>;
type Stop = () => void;
export type Reading = { readonly link: Link; readonly store: Store };

// value: the plan with what each step is for, so its question is asked in plain words.
function plannedOf(read: Told, file: File): Plan | undefined {
    const plan = read.kind === 'answer' ? planOf(read.answer) : undefined;
    return plan === undefined || read.kind !== 'answer'
        ? undefined
        : {
              ...plan,
              ...aloneOf(read.answer),
              holds: { file: servedOf(file.file), parts: partsOf(read.answer) },
          };
}

function fileOf(answer: unknown, machine: string, at: number): File | undefined {
    const file = machinefileOf(machine, answer);
    return file === undefined ? undefined : { ...file, ...rowsOf(answer, at) };
}

// value: the plan an apply of that file would run, or what is waited for before there is one.
function planFollowed(
    link: Link,
    file: File,
    heard: (plan: Plan | undefined, refresh?: Pending) => void,
): Stop {
    return whenAvailable(
        link,
        { call: 'machinefile.plan', input: { machine: file.machine }, word: {} },
        (told) => {
            heard(plannedOf(told, file));
        },
        {
            // invariant: the page of the machine says this wait where its plan stands.
            coming: (says) => {
                heard(undefined, { acting: `${says}.`, kind: 'waiting' });
            },
            report: (read) => {
                heard(undefined, read);
            },
        },
    );
}

const isPlanned = ({ follows, refused }: File): boolean =>
    refused === undefined && follows !== false;

const said = (read: Last, plan: Plan | undefined, refresh = read.refresh): Last => ({
    ...read,
    value: plan === undefined || read.kept ? read.value : { ...read.value, plan },
    ...(refresh === undefined ? {} : { refresh }),
});

// invariant: a machine's Machinefile is watched while it is drawn; for a file the machine follows and the engine did not
// refuse, the plan an apply would run is served beside it, asked each time the file was read anew and never in a loop. The
// plan is kept nowhere else: an apply is handed the digest of the plan its confirmation drew, from the view it was said
// from.
// invariant: an update leaves its row once its Machinefile was read since, so an act of this window asks for it: a file
// invariant: that says the same after it is told by no change.
export function machinefileFollowed({ link, store }: Reading, machine: string): Follow<File> {
    return (heard, again) => {
        let asked: Stop | undefined;
        let isDue = true;
        let last: Last | undefined;
        let of: unknown;
        let plan: Plan | undefined;
        function ask(file: File): void {
            asked?.();
            plan = undefined;
            asked = isPlanned(file)
                ? planFollowed(link, file, (now, refresh) => {
                      plan = now;
                      if (last !== undefined) {
                          heard(said(last, plan, refresh));
                      }
                  })
                : undefined;
        }
        function forget(read: Pending): void {
            asked?.();
            [asked, isDue, last, of, plan] = [undefined, true, undefined, undefined, undefined];
            heard(read);
        }
        const stop = store.follow({
            acted: true,
            call: 'machinefile.list',
            input: { machine },
            read: (answer) => answer,
            what: 'a Machinefile',
        })((read) => {
            if (read.kind !== 'read') {
                forget(read);
                return;
            }
            const file =
                read.kept && of === read.value ? last?.value : fileOf(read.value, machine, read.at);
            if (file === undefined) {
                const told = { answer: read.value, kind: 'answer' } as const;
                forget({ kind: 'unread', said: unreadOf(told, 'a Machinefile') });
                return;
            }
            const isNew = !read.kept && (isDue || of !== read.value);
            [isDue, last, of] = [read.kept, { ...read, value: file }, read.value];
            plan = isNew ? undefined : plan;
            heard(said(last, plan));
            if (isNew) {
                ask(file);
            }
        }, again);
        return () => {
            stop();
            asked?.();
        };
    };
}
