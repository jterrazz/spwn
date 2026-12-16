import type { Action, PageRead, Tone } from '@spwn/core/extension/display';

import type { Fleet } from '../application/fleet/gateway.ts';
import type { Shell } from '../application/gateway/shell.ts';
import { AROUND } from '../application/navigation/state.ts';
import type {
    Guiding,
    Said,
    Walked,
} from '../infrastructure/inbound/window/pages/guide/guiding.ts';
import { checked } from '../infrastructure/outbound/around/checked.ts';
import { NETWORK, PANE, paning, trying } from '../infrastructure/outbound/around/granted.ts';
import { NAMING } from '../infrastructure/outbound/around/guide.ts';
import { LOGIN, turning } from '../infrastructure/outbound/around/login.ts';
import { made } from './confirmed.ts';
import type { Framed } from './confirmed.ts';
import { walking } from './launch.ts';

// value: the steps of the desktop's own Guide the new one reads, each by its page: Open at login is its first.
const STEPS = {
    login: AROUND.guide,
    name: `${AROUND.guide}/name`,
    network: `${AROUND.guide}/local-network`,
    notifications: `${AROUND.guide}/notifications`,
} as const;

type Key = keyof typeof STEPS;

// value: the target of the step that asks macOS for the notifications, as the desktop's own step names it.
const NOTIFICATIONS = 'Notifications';

function walkOf(read: PageRead) {
    const block = read.state === 'read' ? read.document.blocks[0] : undefined;
    return block?.kind === 'steps' ? block : undefined;
}

type On = NonNullable<ReturnType<typeof walkOf>>['on'];

// value: the steps read so far, by their part of the Guide.
type Read = Readonly<Partial<Record<Key, On>>>;

// value: the tones of the desktop's own steps, as the new window's dots say them: what is neither is off.
const TONES: Readonly<Partial<Record<Tone, Said[0]>>> = {
    bad: 'bad',
    busy: 'busy',
    ok: 'ok',
    warn: 'warn',
};

function said(state: readonly [tone: Tone, text: string]): Said {
    return [TONES[state[0]] ?? 'off', state[1]];
}

function stated(on: On): Said {
    return on.badge === undefined ? ['off', ''] : said([on.badge.tone, on.badge.text]);
}

function asks(on: On | undefined, target: string): Action | undefined {
    return on?.actions.find(
        (action) =>
            action.kind === 'call' &&
            action.target === target &&
            action.arguments?.[PANE] === undefined,
    );
}

function waiting(action: Action | undefined): { readonly waits?: string } {
    return action?.kind === 'call' && action.waits !== undefined ? { waits: action.waits } : {};
}

// value: what the last ask of Local Network found, by the tone its step says it in.
const FOUND: Readonly<Partial<Record<Said[0], Walked['network']['found']>>> = {
    bad: 'refused',
    ok: 'allowed',
    warn: 'not-yet',
};

// invariant: Local Network is what the last ask found; the login item is on once granted, and turned by a press
// invariant: where it is granted or where its step offers to turn it on; Notifications ask while their step offers it.
function permitted(
    login: On,
    network: On,
    notifications: On,
): Pick<Walked, 'login' | 'network' | 'notifications'> {
    const on = stated(login)[0] === 'ok';
    const ask = asks(notifications, NOTIFICATIONS);
    return {
        login: { on, said: stated(login), switched: on || asks(login, LOGIN) !== undefined },
        network: {
            found: FOUND[stated(network)[0]] ?? 'untried',
            said: stated(network),
            ...waiting(asks(network, NETWORK)),
        },
        notifications: { asked: ask !== undefined, said: stated(notifications), ...waiting(ask) },
    };
}

// invariant: each part of the Guide is read from the step of the desktop's own that holds its logic, never worked out
// invariant: again, and nothing is said before every step answered once.
function walkedFrom(
    read: Read,
    mac: Shell['mac'],
    hypervisor: Walked['hypervisor'],
): undefined | Walked {
    const { login, name, network, notifications } = read;
    if (
        login === undefined ||
        name === undefined ||
        network === undefined ||
        notifications === undefined
    ) {
        return undefined;
    }
    return {
        ...(hypervisor === undefined ? {} : { hypervisor }),
        ...permitted(login, network, notifications),
        mac: { ...(mac === undefined ? {} : { chip: mac.chip }), said: said(checked(mac)) },
        name: name.field?.text ?? '',
    };
}

// value: the steps the Guide last read, held for the acts that are the buttons those steps hand.
type Held = { read: Read };

// value: the call that saves the name typed, as the name step of the desktop's own makes it.
function naming(typed: string): Action {
    return {
        arguments: { name: typed },
        asks: { kind: 'none' },
        call: NAMING,
        kind: 'call',
        label: 'Save the name',
        weight: 'primary',
    };
}

type Reached = {
    readonly engine: Framed;
    readonly fleet: Pick<Fleet, 'hypervisor'>;
    readonly held: Held;
    readonly shell: Pick<Shell, 'mac'>;
};

// invariant: the steps are followed while the Guide is drawn, and the tree with them.
function following(reached: Reached, heard: (walked: Walked) => void): () => void {
    const { engine, fleet, held, shell } = reached;
    let hypervisor: Walked['hypervisor'];
    const tell = (): void => {
        const walked = walkedFrom(held.read, shell.mac, hypervisor);
        if (walked !== undefined) {
            heard(walked);
        }
    };
    const hear = (key: Key, read: PageRead): void => {
        const walk = walkOf(read);
        if (walk === undefined) {
            return;
        }
        held.read = { ...held.read, [key]: walk.on };
        tell();
    };
    const keys: readonly Key[] = ['name', 'network', 'notifications', 'login'];
    const stops = [
        engine.navigate(() => undefined),
        ...keys.map((key) =>
            engine.read(STEPS[key], {}, (read) => {
                hear(key, read);
            }),
        ),
        fleet.hypervisor((read) => {
            hypervisor =
                read.kind === 'read'
                    ? { name: read.value.name, trust: read.value.trust }
                    : undefined;
            tell();
        }),
    ];
    return () => {
        for (const stop of stops) {
            stop();
        }
    };
}

/**
 * The Guide of the new window, over the `engine` framed by the desktop's own pages (`launch.ts`, `chosen`): what it
 * reads is their steps, with the check of the device the `shell` read and the hypervisor the `fleet` reads; each act
 * of a step is the call that step makes, which the frame answers through the shell or hands the engine. Finished, it is
 * kept by the shell beside what the app keeps.
 */
export function guiding(
    engine: Framed,
    shell: Pick<Shell, 'app' | 'keep' | 'kept' | 'mac'>,
    fleet: Pick<Fleet, 'hypervisor'>,
): Guiding {
    const held: Held = { read: {} };
    return {
        app: shell.app,
        finish: () => {
            shell.keep(walking(shell.kept()));
        },
        follow: (heard) => following({ engine, fleet, held, shell }, heard),
        login: async (on) => await made(engine, turning(on, on ? 'Turn on' : 'Turn off', 'plain')),
        name: async (typed) => await made(engine, naming(typed)),
        notify: async () => await made(engine, asks(held.read.notifications, NOTIFICATIONS)),
        pane: async () => await made(engine, paning('primary')),
        reach: async () => await made(engine, trying('Ask', 'primary')),
    };
}
