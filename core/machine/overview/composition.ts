import type { Need as Found } from '../../engine/findings/contract/findings.ts';
import { defineCall } from '../../extension/bind.ts';
import type { Extension } from '../../extension/extension.ts';
import { runOnMachine } from '../../extension/extension.ts';
import { byLeaf } from '../../extension/filed.ts';
import { defineKey } from '../../extension/key.ts';
import type { Machine } from '../../extension/machine.ts';
import { thisMac } from '../../extension/machine.ts';
import { dashboard, gridIcon } from '../../extension/page.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { brief, read } from './contract/overview.ts';
import type { Need } from './contract/overview.ts';
import type { Judged } from './contract/rows.ts';
import {
    checksKey,
    expectedDocument,
    Judging,
    needed,
    settling,
} from './internal/application/checks.ts';
import type { Declared, Items, Needing } from './internal/application/gateway/checks.ts';
import { Overviews } from './internal/application/overview.ts';
import type { Brief, Needs, Reads } from './internal/application/overview.ts';
import { Library } from './internal/infrastructure/library/library.ts';
import type { Plugins } from './internal/infrastructure/library/library.ts';
import { create, every, fix, overview, pair } from './internal/infrastructure/page/overview.ts';

// value: what the needs brick read of a machine, ranked, as it answers it.
export type Read = (context: Context, machine: string) => Promise<readonly Found[]>;

// value: what the overview answers of the needs when no needs brick is handed to it: one need that says they were not
// read, so the page never says that nothing needs the owner of what nobody read.
const notRead: Need = {
    id: '',
    check: 'needs',
    tone: 'warn',
    says: 'what this machine needs was not read: no brick reads it here',
    repair: 'read the overview again once the engine reads what a machine needs',
    fixes: false,
    unread: true,
};

// value: the Mac that runs a machine, whose own answers a check of its disk reads; none when this engine did not make it.
export type Backing = (context: Context, machine: string) => Promise<Machine | undefined>;

// invariant: only the engine of the Mac that made a machine answers for that Mac, through its own handle: never what the
// machine says of it, and nothing on a computer that is no Mac.
export function backing(
    mac: boolean | undefined,
    given: {
        readonly made: (context: Context, machine: string) => Promise<boolean>;
        readonly open: (part: Extension) => (context: Context, name: string) => Promise<Machine>;
    },
    part: Extension,
): Backing {
    return async (context, machine) =>
        mac === true && (await given.made(context, machine))
            ? await given.open(part)(context, thisMac)
            : undefined;
}

// value: what the brick reads the rows of a machine through, each handed by the program: what the file a machine
// follows declares under a key, the plugins of the Library, whose checks it finds by name, what the plugin brick
// knows of the machine's apps, and the time, the computer's when none is handed. One left out reads nothing of its
// kind: with no reader of a file no check is expected, and with no reader of the apps no item is listed.
export type Checked = {
    readonly host?: Backing | undefined;
    readonly plugin?: Plugins['plugin'] | undefined;
    readonly plugins?: Plugins['plugins'] | undefined;
    readonly declared?: Declared | undefined;
    readonly items?: Items | undefined;
    readonly needing?: Needing | undefined;
    readonly clock?: (() => Date) | undefined;
};

// value: one read of a machine: its rows and their verdict; or, given a check's name, that check's row alone and its
// verdict, its words alone run.
export type Judges = (context: Context, machine: Machine, only?: string) => Promise<Judged>;

function judgingOf(given: Checked): Judging {
    const { clock, declared, items, needing, plugin, plugins } = given;
    return new Judging({
        clock: clock ?? ((): Date => new Date()),
        host: given.host,
        declared,
        items,
        needing,
        shelf:
            plugin === undefined || plugins === undefined
                ? undefined
                : new Library({ plugin, plugins }),
    });
}

// invariant: the rows of a machine and their verdict, read through the handle of whoever asks and never changed.
export function judging(given: Checked): Judges {
    const judged = judgingOf(given);
    return async (context, machine, only) => await judged.read(context, machine, only);
}

// value: what a read of a machine is handed beside its needs and its lines: its size and its title (`Reads`), and
// what its rows are read through (`checked`), which `machinefile list` carries and any brick that shows a machine's
// checks reads; the row and the verdict are this brick's alone. `record` keeps what the need of the checks read, so the
// last checks of a machine and its need say one thing.
export type Beside = Reads & {
    readonly checked?: Checked | undefined;
    readonly record?:
        | ((context: Context, machine: string, rows: Judged['rows']) => Promise<void>)
        | undefined;
};

// value: the rows last read, each one read again since in its place.
function over(before: Judged['rows'], rows: Judged['rows']): Judged['rows'] {
    return before.map((row) => rows.find(({ item }) => item === row.item) ?? row);
}

// invariant: the key `checks` plans no step, ever: a check is read and never set. Its map is read leaf by leaf over
// the chain of a file, the nearest file giving each check its value. What a machine needs of its checks is
// the check `expected`: each that reads another value than its file expects. After an act that settles some of them,
// those alone are read again, over the rows last read of that machine.
function expecting(
    expected: Judging,
    record: Beside['record'],
): Pick<Extension, 'checks' | 'keys'> {
    const kept = new Map<string, Judged['rows']>();
    return {
        checks: [
            {
                // value: each check runs a program on the machine, so it is read after what may change it alone.
                fresh: {
                    after: ['checks.run', 'machinefile.*', 'machines.*', 'plugins.*', 'settings.*'],
                    most: 240,
                },
                name: 'expected',
                // invariant: a record that cannot be kept takes nothing of what the check found.
                read: async (context, machine, acts) => {
                    const name = machine.name();
                    const before = kept.get(name);
                    const part = before === undefined ? undefined : acts;
                    const rows = await expected.checks(context, machine, { acts: part });
                    const all =
                        part === undefined || before === undefined ? rows : over(before, rows);
                    kept.set(name, all);
                    if (rows.length > 0 || part === undefined) {
                        await record?.(context, name, rows).catch(() => undefined);
                    }
                    return needed(all);
                },
                settledBy: settling,
            },
        ],
        keys: [
            byLeaf(
                defineKey({
                    name: checksKey,
                    plan: async (_context, _machine, wanted) => {
                        await expected.expected(wanted);
                        return [];
                    },
                    wanted: expectedDocument,
                }),
            ),
        ],
    };
}

// invariant: the core takes its own place on a machine the way an extension does: this page is a `Page` like any
// other, drawn from blocks, and the brick is handed what the needs brick read of a machine and every page that says
// a line, whether a machine is stopped, none saying none is, the size what runs a machine holds now, none saying
// none holds any, and the title a machine is shown by, none saying each is shown by its name. A need it is handed
// carries its call only as whether `needs fix` runs one: the overview runs nothing.
export function compose(
    needs: Read | undefined,
    briefs: readonly Brief[],
    stopped?: (context: Context, machine: string) => Promise<boolean>,
    reads?: Beside,
): Extension {
    const shown: Needs =
        needs === undefined
            ? async () => await Promise.resolve([notRead])
            : async (context, machine) => {
                  const found = await needs(context, machine);
                  return found.map((need) => ({
                      id: need.id,
                      check: need.check,
                      tone: need.tone,
                      says: need.says,
                      repair: need.repair,
                      fixes: need.fix !== undefined && need.from === thisMac,
                      unread: need.unread,
                  }));
              };
    const overviews = new Overviews(shown, briefs, stopped, reads);
    return {
        name: 'overview',
        summary: 'One read of everything a machine needs from its owner.',
        grants: [runOnMachine],
        ...expecting(judgingOf(reads?.checked ?? {}), reads?.record),
        calls: [
            defineCall({
                declaration: read,
                run: async (context, machine) => await overviews.read(context, machine),
            }),
            defineCall({
                declaration: brief,
                run: async (context, machine) => await overviews.brief(context, machine),
            }),
        ],
        pages: [
            {
                id: 'overview',
                title: 'Overview',
                icon: gridIcon,
                order: 1,
                pattern: dashboard,
                answers: read.name,
                acts: [fix, create, pair],
                blocks: overview,
                every,
            },
        ],
    };
}
