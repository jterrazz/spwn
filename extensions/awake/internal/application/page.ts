import {
    ask,
    asks,
    badge,
    choice,
    choosing,
    document,
    fact,
    facts,
    form,
    ok,
    plain,
    setting,
    split,
    strict,
    switcher,
    text,
} from '@spwn/core/extension';
import type { Ask, Block, Cell, Choosing, Document, Fact, Setting } from '@spwn/core/extension';

import { keep, off, say, awake as shownWire } from '../../contract/awake.ts';
import type { Kept } from '../../contract/awake.ts';

// value: the terms the page offers, each as `awake.keep` takes it, after Off.
const terms: readonly {
    readonly label: string;
    readonly asked: string;
    readonly seconds: number;
}[] = [
    { asked: '30m', label: '30 min', seconds: 1800 },
    { asked: '1h', label: '1 h', seconds: 3600 },
    { asked: '4h', label: '4 h', seconds: 14_400 },
    { asked: '24h', label: '24 h', seconds: 86_400 },
];

// value: the term a switch asks when nothing holds the Mac.
const offered = '1h';

// value: the title of the form of an answer that names no machine.
const unnamed = 'This machine';

function kept(asked: string, battery: boolean): Readonly<Record<string, string>> {
    return battery ? { battery: 'true', for: asked } : { for: asked };
}

function asking(
    machine: string,
    label: string,
    call: string,
    args?: Readonly<Record<string, string>>,
): Ask {
    const nothing = asks({ kind: 'none' });
    return ask({
        ...(args === undefined ? {} : { arguments: args }),
        asks: nothing,
        call,
        label,
        target: machine,
        weight: 'plain',
    });
}

// value: the terms with the one that holds picked, Off when none does.
function options(machine: string, held: Kept | undefined): readonly Choosing[] {
    const stays = held?.battery === true;
    const offAsked = asking(machine, 'Off', off.name);
    return [
        choosing({ action: offAsked, picked: held === undefined }),
        ...terms.map((one) => {
            const pressed = asking(machine, one.label, keep.name, kept(one.asked, stays));
            return choosing({ action: pressed, picked: held?.for === one.seconds });
        }),
    ];
}

// value: the switch that keeps the Mac on battery, on a Mac that has one: the term that holds, or the one offered.
function onBattery(machine: string, held: Kept | undefined): Setting {
    const stays = held?.battery === true;
    const asked = terms.find((one) => one.seconds === held?.for)?.asked ?? offered;
    const press = asking(machine, 'Also on battery', keep.name, kept(asked, !stays));
    return setting({
        control: switcher({ on: stays, press }),
        detail: 'Otherwise unplugging ends it',
        label: 'Also on battery',
    });
}

function quiet(label: string, said: string): Fact {
    const value = text({ quiet: true, text: said });
    return fact({ label, value });
}

// value: what holds now on the Mac, the lid included.
function now(machine: string, held: Kept): Block {
    return facts({
        facts: [
            quiet('Kept for', say(held.for)),
            quiet('Ends', `in ${say(held.left)}`),
            quiet('Lid closed', held.lid ? 'stays awake' : 'ends it'),
            quiet('Unplugged', held.battery ? 'stays awake' : 'ends it'),
        ],
        title: `Now on ${machine}`,
    });
}

// invariant: the presenter is pure: it folds what `awake.show` answered into the Awake page of one Mac, as the
// desktop draws it: a form of the terms with the one that holds picked, Off when none does; the battery switch on a
// Mac that has one; beside it, what holds now, the lid included. It says no moment, since the answer gives none, and
// offers no switch of the lid, which asks the rights of an administrator.
export function awake(answer: string): Document {
    const { battery, kept: said, machine } = strict(answer, shownWire);
    const held = said ?? undefined;
    const control = choice({ options: options(machine, held) });
    const detail = battery
        ? 'From 1 minute to 24 hours, then it ends by itself'
        : `${machine} has no battery: it is kept on its power adapter alone`;
    const rows: Setting[] = [setting({ control, detail, label: 'Keep awake' })];
    if (battery) {
        rows.push(onBattery(machine, held));
    }
    const aside: Cell =
        held === undefined
            ? badge({ text: 'Sleeps normally', tone: plain })
            : badge({ text: `Awake · ${say(held.left)} left`, tone: ok });
    const main = [form({ aside, rows, title: machine === '' ? unnamed : machine })];
    const side = held === undefined ? [] : [now(machine, held)];
    const end =
        held === undefined ? [] : [{ ...asking(machine, 'End now', off.name), weight: 'danger' }];
    return document({
        ...(end.length === 0 ? {} : { actions: end }),
        blocks: [split({ main, side })],
        says: 'Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac.',
    });
}
