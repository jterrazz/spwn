import type { Action, PageRead, Tone } from '@spwn/core/extension/display';

import type { Fleet, Ran } from '../application/fleet/gateway.ts';
import type { Acted, Confirmed, Engine } from '../application/gateway/engine.ts';
import type { Shell } from '../application/gateway/shell.ts';
import { AROUND } from '../application/navigation/state.ts';
import type {
    Guiding,
    Said,
    Walked,
} from '../infrastructure/inbound/graphite/pages/guide/guiding.ts';
import { checked } from '../infrastructure/outbound/around/checked.ts';
import { NETWORK, PANE, paning, trying } from '../infrastructure/outbound/around/granted.ts';
import { NAMING } from '../infrastructure/outbound/around/guide.ts';
import { LOGIN, turning } from '../infrastructure/outbound/around/login.ts';
import { firstOpened } from './launch.ts';
import type { Launch } from './launch.ts';

/** Whether a launch draws the Guide, over what its shell `held`: the rule of a first launch, `firstOpened`. */
export function guidedAt(launch: Launch, held: string | undefined): boolean {
    return firstOpened(launch, held).page === AROUND.guide;
}

// value: the steps of the desktop's own Guide the new one reads, each by its page: Open at login is its first.
const STEPS = {
    login: AROUND.guide,
    machines: `${AROUND.guide}/machines`,
    name: `${AROUND.guide}/name`,
    network: `${AROUND.guide}/local-network`,
    notifications: `${AROUND.guide}/notifications`,
} as const;

type Key = keyof typeof STEPS;

// value: the target of the step that asks macOS for the notifications, as the desktop's own step names it.
const NOTIFICATIONS = 'Notifications';

// value: what a finished Guide leaves in what the app keeps between two launches, so the next one is no first launch.
const WALKED = { guide: 'walked' } as const;

// value: what a press says where the step it belongs to offers it no more.
const CLOSED = 'This step offers that no more: it reads macOS again.';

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

// value: what the last try of Local Network found, by the tone its step is left in.
const FOUND: Readonly<Partial<Record<Said[0], Walked['network']['found']>>> = {
    bad: 'refused',
    ok: 'allowed',
};

// invariant: Local Network is what the last try found; the login item is on once granted, and turned by a press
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
    const { login, machines, name, network, notifications } = read;
    if (
        login === undefined ||
        name === undefined ||
        network === undefined ||
        notifications === undefined
    ) {
        return undefined;
    }
    const setup =
        machines === undefined
            ? {}
            : { machines: { made: stated(machines)[0] === 'ok', said: stated(machines) } };
    return {
        ...(hypervisor === undefined ? {} : { hypervisor }),
        ...permitted(login, network, notifications),
        mac: { ...(mac === undefined ? {} : { chip: mac.chip }), said: said(checked(mac)) },
        ...setup,
        name: name.field?.text ?? '',
    };
}

function ranOf(acted: Acted): Ran {
    return acted.state === 'done'
        ? { kind: 'done', said: acted.says }
        : { kind: 'refused', said: acted.why };
}

function parsed(text: string | undefined): Record<string, unknown> {
    try {
        const value: unknown = JSON.parse(text ?? '');
        return typeof value === 'object' && value !== null ? { ...value } : {};
    } catch {
        return {};
    }
}

type Framed = Pick<Engine, 'act' | 'navigate' | 'read'>;

// value: the steps the Guide last read, held for the acts that are the buttons those steps hand.
type Held = { read: Read };

// invariant: an act of the Guide is the call a step of the desktop's own makes, handed to the frame as it is; a
// invariant: press whose step offers it no more is refused, and nothing is asked.
async function made(
    engine: Framed,
    action: Action | undefined,
    confirmed: Confirmed,
): Promise<Ran> {
    if (action?.kind !== 'call') {
        return { kind: 'refused', said: CLOSED };
    }
    const acted = await engine.act({
        arguments: action.arguments ?? {},
        call: action.call,
        confirmed,
        ...(action.target === undefined ? {} : { target: action.target }),
    });
    return ranOf(acted);
}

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

// invariant: the steps are followed while the Guide is drawn, and the tree with them, since the step that sets this
// invariant: account up for machines is learnt from it alone: that step is read while the walk lists it, and
// invariant: forgotten once it does not.
function following(reached: Reached, heard: (walked: Walked) => void): () => void {
    const { engine, fleet, held, shell } = reached;
    let hypervisor: Walked['hypervisor'];
    let machines: (() => void) | undefined;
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
        if (key === 'login') {
            listed(walk.steps.some((stage) => stage.opens === STEPS.machines));
        }
        tell();
    };
    function listed(setup: boolean): void {
        if (setup && machines === undefined) {
            machines = engine.read(STEPS.machines, {}, (read) => {
                hear('machines', read);
            });
        } else if (!setup && machines !== undefined) {
            machines();
            machines = undefined;
            const { machines: _left, ...rest } = held.read;
            held.read = rest;
        }
    }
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
        machines?.();
    };
}

/**
 * The Guide of the new window, over the `engine` framed by the desktop's own pages (`launch.ts`, `chosen`): what it
 * reads is their steps, with the check of the device the `shell` read and the hypervisor the `fleet` reads; each act
 * of a step is the call that step makes, which the frame answers through the shell or hands the engine, the setup of
 * the account with the owner's yes, which its step is. Finished, it is kept by the shell beside what the app keeps.
 */
export function guiding(
    engine: Framed,
    shell: Pick<Shell, 'app' | 'keep' | 'kept' | 'mac'>,
    fleet: Pick<Fleet, 'hypervisor'>,
): Guiding {
    const held: Held = { read: {} };
    const none: Confirmed = { kind: 'none' };
    return {
        app: shell.app,
        finish: () => {
            const before = parsed(shell.kept());
            shell.keep(JSON.stringify({ ...before, ...WALKED }));
        },
        follow: (heard) => following({ engine, fleet, held, shell }, heard),
        login: async (on) =>
            await made(engine, turning(on, on ? 'Turn on' : 'Turn off', 'plain'), none),
        name: async (typed) => await made(engine, naming(typed), none),
        notify: async () => await made(engine, asks(held.read.notifications, NOTIFICATIONS), none),
        own: async () => {
            const remedy = held.read.machines?.actions.find((action) => action.kind === 'call');
            return await made(engine, remedy, { kind: 'yes' });
        },
        pane: async () => await made(engine, paning('primary'), none),
        reach: async () => await made(engine, trying('Check', 'primary'), none),
    };
}
