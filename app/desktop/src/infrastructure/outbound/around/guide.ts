import type { Action, PageDocument, Stage } from '@spwn/core/extension/display';

import type { Hypervisor } from '../../../application/gateway/engine.ts';
import type { Mac } from '../../../application/gateway/shell.ts';
import { AROUND, first } from '../../../application/navigation/state.ts';
import { call, opening } from '../demo/cells.ts';
import {
    asking,
    granted,
    granting,
    reaching,
    summed,
    tryingAll,
    UNREAD,
    WAITS,
} from './granted.ts';
import type { Guided, State, Walk } from './granted.ts';
import { proposedAtEnd, proposedFirst } from './login.ts';
import { walkOf } from './marked.ts';

// value: the room a first machine takes on the disk of this Mac, in bytes, which the Guide asks of it: a macOS image of
// value: Tart unpacks to about 50 GB.
const ROOM = 50_000_000_000;

const GB = 1_000_000_000;

// invariant: the step that checks this Mac says what the shell read: a chip that is not Apple silicon first, since no
// invariant: machine runs there, then a disk with less than the room of a first machine, and "Not read" when nothing
// invariant: was read, never a check passed.
function checked(mac: Mac | undefined): State {
    if (mac === undefined) {
        return UNREAD;
    }
    const free = `${String(Math.floor(mac.free / GB))} GB free`;
    if (mac.chip !== 'apple') {
        return ['bad', 'Not Apple silicon'];
    }
    if (mac.free < ROOM) {
        return ['warn', `${free}, ${String(ROOM / GB)} GB needed`];
    }
    return ['ok', `Apple silicon · ${free}`];
}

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
    'local-network': `A macOS privacy permission. Without it a machine is created and never answers. ${WAITS}.`,
    notifications: `A macOS permission. Its prompt shows once you press Ask. ${WAITS}.`,
};

// value: what the step This Mac says of the hypervisor's copy, by the trust the engine read in it.
const HELD: Readonly<Record<Hypervisor['trust'], string>> = {
    'not-placed': 'its copy not placed yet',
    'not-read': 'its copy not read',
    trusted: 'trusted',
    untrusted: 'untrusted: Spwn will not run its copy',
};

// invariant: the step This Mac says the hypervisor as the engine read it, and "not read" while nothing answered; the
// invariant: reference's walk, which reads no engine, says nothing of it.
function hypervised(detail: string, hypervisor: Guided['hypervisor']): string {
    if (hypervisor === undefined) {
        return detail;
    }
    if (hypervisor === 'unread') {
        return `${detail} Tart: not read.`;
    }
    const named =
        hypervisor.version === undefined
            ? hypervisor.name
            : `${hypervisor.name} ${hypervisor.version}`;
    return `${detail} Machines run on ${named}, ${HELD[hypervisor.trust]}.`;
}

// value: the call the name step saves the name of this Mac by, which the engine answers with the name it kept.
export const NAMING = 'setup.init';

function stepped(id: string): string {
    return id === WALK[0]?.[0] ? AROUND.guide : `${AROUND.guide}/${id}`;
}

// invariant: the step Open at login proposes Turn on as its primary press while the app's login item is not
// invariant: registered, on by default, and Ready proposes it again at the end of the walk; once on, Next.
// invariant: a step that asks macOS for something calls `permissions.ask` on it, the one that names this Mac calls
// invariant: `setup.init` with the name typed, and every other button opens a page: the next step, the first page of
// invariant: Machine once the walk ends, or Permissions. With the permissions not read, an Ask is drawn closed, saying
// invariant: what it waits for; a permission read granted or denied offers Next in place of its Ask, and Local Network
// invariant: the buttons of what its last try found (`granted.ts`). The name is saved on either path, the process
// invariant: letting `setup.init` through, and on the engine path its field starts empty, since the engine refuses
// invariant: "This Mac" as a name (plan amendment 140 (a), R9). Once the engine kept a name, the step goes on by Next
// invariant: and still offers to save another (QA-FINAL's R9). The setup step of a home with no marker offers first
// invariant: the engine's own button as it handed it, `setup.own`, which asks the owner's yes, and once a tree is read
// invariant: without it goes on by Next (QA-FIX-8 ruling).
function leading(walk: Walk, next: string, given: Guided): readonly Action[] {
    const [id, label] = walk;
    const skip = opening('Skip', next);
    const found = reaching(id, given);
    if (found !== undefined) {
        return [...tryingAll(found, next), skip];
    }
    if (id === 'notifications' || id === 'local-network') {
        const ask = asking(id, label, given);
        return ask === undefined ? [opening('Next', next, 'primary'), skip] : [ask, skip];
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
            opening('Open Spwn', first('machine'), 'primary'),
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
        const saved = `Saved: Spwn calls this Mac ${given.named}.`;
        return [id, label, says, saved, 'ok', ['ok', given.named], needed];
    }
    if (given.permissions !== 'reference' && id === 'name') {
        return [id, label, says, detail, undefined, walk[5], needed];
    }
    return walk;
}

/**
 * The Guide of the first launch on the step a page names, as the reference draws it, with this Mac checked from what
 * the shell read and the permissions as `given` says them; none for a step it has not.
 */
export function guided(page: string, given: Guided): PageDocument | undefined {
    const all = walkOf(WALK, given.machines);
    const walk = all.map((one) => walked(one, given));
    const at = walk.findIndex(([id]) => stepped(id) === page);
    const on = walk[at];
    if (on === undefined) {
        return undefined;
    }
    const [id, label, says, detail] = on;
    const [tone, text] = on[5];
    const needed = on[6];
    const counted = `Step ${String(at + 1)} of ${String(all.length)}`;
    return {
        blocks: [
            {
                foot: 'Nothing here is forced: skip any step and Spwn still runs.',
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
                                      (given.permissions === 'reference' ? 'This Mac' : ''),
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
                title: 'Welcome to Spwn',
            },
        ],
        says: 'The first launch, one step at a time',
    };
}
