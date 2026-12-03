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
import type { Ask, Block, Cell, Choosing, Setting } from '@spwn/core/extension';
import type { Document } from '@spwn/core/extension';

import { awake as shownWire, keep, off, say } from '../contract/awake.ts';

// value: the terms the page offers, each as `awake.keep` takes it, after Off.
const terms: readonly { readonly label: string; readonly asked: string; readonly seconds: number }[] = [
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
    return ask({
        ...(args === undefined ? {} : { arguments: args }),
        asks: asks({ kind: 'none' }),
        call,
        label,
        target: machine,
        weight: 'plain',
    });
}

// invariant: the presenter is pure: it folds what `awake.show` answered into the Awake page of one Mac, as the
// desktop draws it: a form of the terms with the one that holds picked, Off when none does; the battery switch on a
// Mac that has one; beside it, what holds now, the lid included. It says no moment, since the answer gives none, and
// offers no switch of the lid, which asks the rights of an administrator.
export function awake(answer: string): Document {
    const shown = strict(answer, shownWire);
    const held = shown.kept ?? undefined;
    let asked = offered;
    const options: Choosing[] = [
        choosing({ action: asking(shown.machine, 'Off', off.name), picked: held === undefined }),
    ];
    for (const one of terms) {
        const picked = held !== undefined && held.for === one.seconds;
        if (picked) {
            asked = one.asked;
        }
        options.push(
            choosing({
                action: asking(shown.machine, one.label, keep.name, kept(one.asked, held?.battery === true)),
                picked,
            }),
        );
    }
    const rows: Setting[] = [
        setting({
            control: choice({ options }),
            detail: shown.battery
                ? 'From 1 minute to 24 hours, then it ends by itself'
                : `${shown.machine} has no battery: it is kept on its power adapter alone`,
            label: 'Keep awake',
        }),
    ];
    if (shown.battery) {
        const stays = held?.battery === true;
        rows.push(
            setting({
                control: switcher({
                    on: stays,
                    press: asking(shown.machine, 'Also on battery', keep.name, kept(asked, !stays)),
                }),
                detail: 'Otherwise unplugging ends it',
                label: 'Also on battery',
            }),
        );
    }
    let aside: Cell = badge({ text: 'Sleeps normally', tone: plain });
    const side: Block[] = [];
    let actions: Ask[] | undefined;
    if (held !== undefined) {
        aside = badge({ text: `Awake · ${say(held.left)} left`, tone: ok });
        side.push(
            facts({
                facts: [
                    fact({ label: 'Kept for', value: text({ quiet: true, text: say(held.for) }) }),
                    fact({ label: 'Ends', value: text({ quiet: true, text: `in ${say(held.left)}` }) }),
                    fact({
                        label: 'Lid closed',
                        value: text({ quiet: true, text: held.lid ? 'stays awake' : 'ends it' }),
                    }),
                    fact({
                        label: 'Unplugged',
                        value: text({ quiet: true, text: held.battery ? 'stays awake' : 'ends it' }),
                    }),
                ],
                title: `Now on ${shown.machine}`,
            }),
        );
        actions = [{ ...asking(shown.machine, 'End now', off.name), weight: 'danger' }];
    }
    const main: Block[] = [
        form({ aside, rows, title: shown.machine === '' ? unnamed : shown.machine }),
    ];
    return document({
        ...(actions === undefined ? {} : { actions }),
        blocks: [split({ main, side })],
        says: 'Keeps a Mac from sleeping while Spwn is open. A machine follows its Mac.',
    });
}
