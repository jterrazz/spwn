import { Button, Dot, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Permission } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { stamp } from '../../../../../application/fleet/said.ts';
import { named } from '../../../../../application/gateway/shell.ts';
import type { Known } from '../../../../../application/gateway/shell.ts';
import { usePage } from '../../shell/context.tsx';
import { ReadNote } from '../journal/note.tsx';
import { FOUND, LABELS, LOCAL_NETWORK, PRESSES, useNetwork } from './network.ts';
import type { Asking } from './network.ts';
import { useNotified } from './notifications.ts';
import type { Notified } from './notifications.ts';
import { useNoSensor } from './sensor.ts';
import type { Seen } from './trusts.ts';

// value: a permission's state as the page says it: granted is Allowed, denied is Denied, and what is not asked or not
// value: needed says Not asked; any other word is capitalised and left off.
function seenOf(permission: Permission): Seen {
    switch (permission.state) {
        case 'granted': {
            return { tone: 'ok', word: 'Allowed' };
        }
        case 'denied': {
            return { tone: 'bad', word: 'Denied' };
        }
        case 'not-asked':
        case 'not-needed': {
            return { tone: 'off', word: 'Not asked' };
        }
        default: {
            const word = permission.state.replaceAll('-', ' ');
            return { tone: 'off', word: `${word.charAt(0).toUpperCase()}${word.slice(1)}` };
        }
    }
}

// value: Touch ID on a Mac macOS says has no sensor connected: nothing to ask, said as such rather than as missing.
const TOUCH_ID = 'Touch ID';
const NO_SENSOR: Seen = {
    does: 'No Touch ID sensor is connected to this Mac, so there is nothing to allow.',
    tone: 'off',
    word: 'No sensor',
};

// invariant: what an earlier launch found is said as such, with when, and never as what macOS holds now: macOS says
// invariant: that to no read, and a read by asking could show its prompt, so a fresh answer waits for the press.
function knownAs(known: Known, now: number): Seen {
    const when = known.at === undefined ? 'in an earlier launch' : stamp(known.at, now);
    const last = `Last checked ${when}. macOS gives no way to read it again without asking.`;
    if (known.found === 'allowed') {
        return { does: last, tone: 'off', word: 'Allowed when last checked' };
    }
    const does = FOUND['refused-or-unreachable'][2] ?? '';
    return { does: `${does} ${last}`, tone: 'off', word: 'Not allowed when last checked' };
}

// invariant: Local Network is said as the last ask of the app found it, which macOS says to no read: that macOS asks
// invariant: while a first one waits for the owner, what it found once it answered, what an earlier launch found
// invariant: before that, and the engine's word where none ever asked.
function askedAs(permission: Permission, asking: Asking, now: number): Seen {
    const { busy, found, known } = asking;
    if (busy) {
        const first = known === undefined && found !== 'refused-or-unreachable';
        return { tone: 'busy', word: first ? 'macOS is asking' : 'Checking' };
    }
    if (known !== undefined) {
        return knownAs(known, now);
    }
    if (found === 'untried') {
        return seenOf(permission);
    }
    const [tone, word, does] = FOUND[found];
    return { tone, word, ...(does === undefined ? {} : { does }) };
}

// value: the presses of the row and the word of its ask: those of the last ask, or a check again of what an earlier
// value: launch found, after System Settings where that was no.
function pressesOf({ found, known }: Asking): readonly [readonly ('ask' | 'open')[], string] {
    if (known === undefined) {
        return [PRESSES[found], LABELS[found]];
    }
    return [known.found === 'allowed' ? ['ask'] : ['open', 'ask'], 'Check again'];
}

// invariant: the row offers the ask of Local Network wherever macOS has not let the app through, and System Settings
// invariant: beside it once an ask was held, by the pane it opens on, since macOS has no address for the list itself;
// invariant: nothing while one waits for the owner, nor once allowed.
function Asks({ asking }: { readonly asking: Asking }): null | ReactElement {
    if (asking.busy) {
        return null;
    }
    const [presses, label] = pressesOf(asking);
    return (
        <>
            {presses.map((press, at) =>
                press === 'ask' ? (
                    <Button key={press} press={asking.ask} weight={at === 0 ? 'primary' : 'quiet'}>
                        {label}
                    </Button>
                ) : (
                    <Button key={press} press={asking.open} weight={at === 0 ? 'primary' : 'quiet'}>
                        Open Privacy & Security
                    </Button>
                ),
            )}
        </>
    );
}

// value: a permission as its row draws it: the asks of Local Network where the engine holds no grant of it, the press of
// value: the notifications, and the word of either before the engine's.
function rowOf(
    permission: Permission,
    { asked, network, noSensor, now }: Rowed,
): { readonly asking?: Asking | undefined; readonly notified?: Notified | undefined } & {
    readonly seen: Seen;
} {
    if (permission.state === 'granted') {
        return { seen: seenOf(permission) };
    }
    if (noSensor && permission.name === TOUCH_ID) {
        return { seen: NO_SENSOR };
    }
    if (network !== undefined && permission.name.toLowerCase() === LOCAL_NETWORK) {
        return { asking: network, seen: askedAs(permission, network, now) };
    }
    const notified = asked(permission);
    return { notified, seen: notified?.seen ?? seenOf(permission) };
}

type Rowed = {
    readonly asked: (permission: Permission) => Notified | undefined;
    readonly network: Asking | undefined;
    readonly noSensor: boolean;
    readonly now: number;
};

/** The permissions macOS gives the app, each with its state and the one press that changes it. */
export function Permissions({
    app,
    permissions,
}: {
    readonly app: string;
    readonly permissions: Read<readonly Permission[]>;
}): null | ReactElement {
    const { begin, clock, shell } = usePage();
    const network = useNetwork(shell?.network, begin);
    const noSensor = useNoSensor(shell, begin);
    const asked = useNotified();
    if (permissions.kind === 'waiting') {
        return null;
    }
    const rowed = { asked, network, noSensor, now: clock() };
    return (
        <Section title="macOS permissions">
            <ReadNote read={permissions} />
            {(permissions.kind === 'read' ? permissions.value : []).map((permission) => {
                const { asking, notified, seen } = rowOf(permission, rowed);
                return (
                    <div className="setrow" key={permission.name}>
                        <div className="tx">
                            <b>{permission.name}</b>
                            <span>{named(seen.does ?? permission.reason, app)}</span>
                        </div>
                        <span className="st">
                            <Dot tone={seen.tone} />
                            {seen.word}
                        </span>
                        {asking === undefined ? null : <Asks asking={asking} />}
                        {notified === undefined ? null : (
                            <Button press={notified.press} weight="primary">
                                {notified.label}
                            </Button>
                        )}
                    </div>
                );
            })}
        </Section>
    );
}
