import type { Action, PageDocument, Stage } from '@spwn/core/extension/display';

import { named, product } from '../../../application/gateway/shell.ts';
import { AROUND, first } from '../../../application/navigation/state.ts';
import { call, opening } from '../demo/cells.ts';
import { checked, hypervised } from './checked.ts';
import {
    asking,
    CHECK_WAITS,
    granted,
    granting,
    NETWORK,
    reaching,
    summed,
    tryingAll,
    UNREAD,
    WAITS,
} from './granted.ts';
import type { Guided, State, Walk } from './granted.ts';
import { proposedAtEnd, proposedFirst } from './login.ts';
import { walkOf } from './marked.ts';

// value: the steps of the Guide of the reference: each its name, what it says and the detail of it, the tone it is
// value: left in once behind, its state as the reference draws it, and what is needed of it.
const WALK: readonly Walk[] = [
    [
        'login',
        'Open at login',
        'Spwn opens when you log in, in the menu bar.',
        'A login item of macOS. Without it you open Spwn yourself after each restart.',
        'ok',
        ['ok', 'Granted'],
        'optional',
    ],
    [
        'notifications',
        'Notifications',
        'Spwn tells you when a long act ends or needs you.',
        'A macOS permission. Its prompt shows only after you press Ask.',
        undefined,
        ['plain', 'Not asked'],
        'optional',
    ],
    [
        'local-network',
        'Local Network',
        'Spwn reaches the VMs it runs on this Mac and your Macs nearby.',
        'A macOS privacy permission. Without it a machine is created and never answers.',
        'warn',
        ['busy', 'Checking'],
        'needed to reach your machines',
    ],
    [
        'this-mac',
        'This Mac',
        'Spwn runs its machines on Apple silicon, on the disk of this Mac.',
        'A first machine takes about 50 GB of that disk; each later one takes what its image and its work hold.',
        undefined,
        UNREAD,
        'needed to run machines',
    ],
    [
        'name',
        "This Mac's name",
        'How this Mac is called in your fleet.',
        '',
        'ok',
        ['plain', 'Not set'],
        '',
    ],
    [
        'ready',
        'Ready',
        'Spwn runs. One permission is still missing: Local Network.',
        'Find it in Settings, under Permissions, and in the Inbox under Needs you. Spwn reminds you once per version, never more.',
        'warn',
        ['warn', '1 missing'],
        '',
    ],
];

// value: what each step that asks says of its prompt while its Ask is closed, in place of the reference's detail.
const CLOSED: Readonly<Record<string, string>> = {
    'local-network': `A macOS privacy permission. Without it a machine is created and never answers. ${CHECK_WAITS}.`,
    notifications: `A macOS permission. Its prompt shows once you press Ask. ${WAITS}.`,
};

// value: the call the name step saves the name of this Mac by, which the engine answers with the name it kept.
export const NAMING = 'setup.init';

function stepped(id: string): string {
    return id === WALK[0]?.[0] ? AROUND.guide : `${AROUND.guide}/${id}`;
}

// invariant: the buttons of a step that asks macOS before any try: Local Network's Check, closed while the permissions
// invariant: are not read, since it offers no Ask (plan amendment 195 (a)); the Ask of the others, or Next once
// invariant: macOS shows no prompt for it.
function askingAll(walk: Walk, next: string, given: Guided): readonly Action[] {
    const [id, label] = walk;
    const skip = opening('Skip', next);
    if (id === 'local-network' && given.permissions === 'unread') {
        return [
            call('Check', 'permissions.ask', {
                target: NETWORK,
                waits: CHECK_WAITS,
                weight: 'primary',
            }),
            skip,
        ];
    }
    if (id === 'local-network' && given.permissions === 'reference') {
        return [...tryingAll('untried', next), skip];
    }
    const ask = asking(id, label, given);
    return ask === undefined ? [opening('Next', next, 'primary'), skip] : [ask, skip];
}

// invariant: the step Open at login proposes Turn on as its primary press while the app's login item is not
// invariant: registered, on by default, and Ready proposes it again at the end of the walk; once on, Next.
// invariant: a step that asks macOS for something calls `permissions.ask` on it, the one that names this Mac calls
// invariant: `setup.init` with the name typed, and every other button opens a page: the next step, the first page of
// invariant: Machine once the walk ends, or Permissions. With the permissions not read, an Ask is drawn closed, saying
// invariant: what it waits for; a permission read granted or denied offers Next in place of its Ask, and Local Network
// invariant: the buttons of what its last try found (`granted.ts`). The name is saved on either path, the process
// invariant: letting `setup.init` through, and on the engine path its field starts with the name macOS says of this
// invariant: Mac, empty where it says none, never "This Mac", which the engine refuses (amendments 140 (a), 193 (3)). Once the engine kept a name, the step goes on by Next
// invariant: and still offers to save another (QA-FINAL's R9). The setup step of a home with no marker offers first
// invariant: the engine's own button as it handed it, `setup.own`, which asks the owner's yes, and once a tree is read
// invariant: without it goes on by Next (QA-FIX-8 ruling).
function leading(walk: Walk, next: string, given: Guided): readonly Action[] {
    const [id] = walk;
    const skip = opening('Skip', next);
    const found = reaching(id, given);
    if (found !== undefined) {
        return [...tryingAll(found, next), skip];
    }
    if (id === 'notifications' || id === 'local-network') {
        return askingAll(walk, next, given);
    }
    if (id === 'name') {
        return given.named === undefined
            ? [call('Save the name', NAMING, { weight: 'primary' }), skip]
            : [opening('Next', next, 'primary'), call('Save the name', NAMING)];
    }
    if (id === 'machines' && given.machines !== undefined) {
        return given.machines === 'made'
            ? [opening('Next', next, 'primary'), skip]
            : [given.machines.remedy, skip];
    }
    if (id === 'ready') {
        return [
            opening(`Open ${given.app ?? product}`, first('machine'), 'primary'),
            ...proposedAtEnd(granting('login', given)),
            opening('Open Permissions', AROUND.settings),
        ];
    }
    if (id === 'login') {
        return proposedFirst(granting(id, given), next, skip);
    }
    return [opening('Next', next, 'primary'), skip];
}

// invariant: Ready never says Spwn runs on a Mac whose chip is not Apple silicon: it says no machine runs there, in the
// invariant: tone of that check. With the permissions not read, it says so, and claims none missing nor granted.
function ready(walk: Walk, mac: State, given: Guided): Walk {
    const [id, label] = walk;
    const needed = walk[6];
    if (mac[0] === 'bad') {
        return [
            id,
            label,
            'Spwn runs no machine on this Mac: its chip is not Apple silicon.',
            'Machines run on Apple silicon alone. Spwn still opens here, and drives the machines of your other Macs once they are paired.',
            'bad',
            mac,
            needed,
        ];
    }
    if (given.permissions === 'unread') {
        return [
            id,
            label,
            'Spwn runs. What macOS lets it do is not read here yet.',
            'Each permission is asked from its own step, and from Settings once Permissions is read there.',
            undefined,
            UNREAD,
            needed,
        ];
    }
    if (given.permissions === 'reference') {
        return walk;
    }
    return summed(walk, given.permissions);
}

// invariant: the step that checks this Mac takes its state from what the shell read, and is left in that tone once
// invariant: behind; a step of a permission not read says so, says why its Ask is closed, and is left in no tone; the
// invariant: name, until the engine said it kept one, is left in no tone either, then in the tone of a step done, saying
// invariant: the name kept; Ready follows both (QA-REAL's findings 7 and 8, QA-FINAL's R9).
function walked(walk: Walk, given: Guided): Walk {
    const [id, label, says, detail] = walk;
    const needed = walk[6];
    const mac = checked(given.mac);
    if (id === 'this-mac') {
        return [id, label, says, hypervised(detail, given.hypervisor), mac[0], mac, needed];
    }
    if (id === 'ready') {
        return ready(walk, mac, given);
    }
    if (
        granting(id, given) === 'unread' ||
        (given.permissions === 'unread' && CLOSED[id] !== undefined)
    ) {
        return [id, label, says, CLOSED[id] ?? detail, undefined, UNREAD, needed];
    }
    const read = granted(walk, given);
    if (read !== undefined) {
        return read;
    }
    if (id === 'name' && given.named !== undefined) {
        const saved = `${named('Saved: Spwn calls this Mac', given.app ?? product)} ${given.named}.`;
        return [id, label, says, saved, 'ok', ['ok', given.named], needed];
    }
    if (given.permissions !== 'reference' && id === 'name') {
        return [id, label, says, detail, undefined, walk[5], needed];
    }
    return walk;
}

/**
 * The Guide of the first launch on the step a page names, as the reference draws it, with this Mac checked from what
 * the shell read and the permissions as `given` says them, each of its sentences said in the name of the app `given`
 * names, the product's word where it names none; none for a step it has not.
 */
export function guided(page: string, given: Guided): PageDocument | undefined {
    const app = given.app ?? product;
    const all = walkOf(WALK, given.machines);
    const walk = all.map((one) => walked(one, given));
    const at = walk.findIndex(([id]) => stepped(id) === page);
    const on = walk[at];
    if (on === undefined) {
        return undefined;
    }
    const [id, label] = on;
    // invariant: the saved line of the name step holds the name the owner typed, its own words named before it: it is
    // invariant: never named again, so a Mac named Spwn stays Spwn in Spwn Next.
    const typed = id === 'name' && given.named !== undefined;
    const [says, detail] = [named(on[2], app), typed ? on[3] : named(on[3], app)];
    const [tone, stated] = on[5];
    const text = named(stated, app);
    const needed = on[6];
    const counted = `Step ${String(at + 1)} of ${String(all.length)}`;
    return {
        blocks: [
            {
                foot: named('Nothing here is forced: skip any step and Spwn still runs.', app),
                kind: 'steps',
                on: {
                    actions: leading(on, stepped(all[at + 1]?.[0] ?? id), given),
                    detail,
                    label,
                    needed: needed === '' ? counted : `${counted} · ${needed}`,
                    says,
                    ...(id === 'name'
                        ? {
                              field: {
                                  argument: 'name',
                                  label: 'The name of this Mac',
                                  text:
                                      given.named ??
                                      (given.permissions === 'reference'
                                          ? 'This Mac'
                                          : (given.mac?.name ?? '')),
                              },
                          }
                        : { badge: { text, tone } }),
                },
                steps: walk.map((one, place): Stage => ({
                    current: place === at,
                    label: one[1],
                    opens: stepped(one[0]),
                    ...(place < at && one[4] !== undefined ? { tone: one[4] } : {}),
                })),
                title: `Welcome to ${app}`,
            },
        ],
        says: 'The first launch, one step at a time',
    };
}
