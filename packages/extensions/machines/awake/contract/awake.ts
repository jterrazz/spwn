import { failed, Mode, refused, wire } from '@spwn/core/extension';
import type { Declaration } from '@spwn/core/extension';

// value: the declared value a document is read by, as a declaration names what it answers.
type Wired<T> = Declaration<Readonly<Record<never, never>>, T>['answers'];

// invariant: a length of seconds is said in hours and minutes, the hours first and none of a count of zero: "30 min",
// "4 h", "3 h 12 min". A part of a minute is not said.
export function say(seconds: number): string {
    const hours = Math.trunc(seconds / 3600);
    const minutes = Math.trunc((seconds % 3600) / 60);
    if (hours === 0) {
        return `${String(minutes)} min`;
    }
    return minutes === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(minutes)} min`;
}

// value: a keep-awake that holds: the term it was asked for and what is left of it, in seconds, whether it stays
// once the Mac is unplugged, and whether it stays with the lid closed.
export type Kept = {
    readonly for: number;
    readonly left: number;
    readonly battery: boolean;
    readonly lid: boolean;
};

// value: whether a Mac is kept from sleeping, and how it is powered, as it was read: whether it has a battery, its
// charge in percent, none without one, and whether it draws from it now; `kept` is null when nothing holds it; `at`,
// which `awake.show` alone says, is when it was read, by the engine's clock.
export type Awake = {
    readonly machine: string;
    readonly battery: boolean;
    readonly percent: number;
    readonly 'on-battery': boolean;
    readonly kept?: Kept | null;
    readonly at?: string;
};

const kept = wire.document('', {
    for: wire.integer(),
    left: wire.integer(),
    battery: wire.bool(),
    lid: wire.bool(),
});

// invariant: the document is written whole, `kept` null when nothing holds the Mac; read back, a null `kept` is left
// out.
export const awake: Wired<Awake> = wire.document('', {
    machine: wire.text(),
    battery: wire.bool(),
    percent: wire.integer(),
    'on-battery': wire.bool(),
    kept: wire.sometimes(kept),
    at: wire.sometimes(wire.text()),
});

export const outOfBounds = new Mode({
    code: 'awake.out-of-bounds',
    repair: 'ask a term such as 30m, 4h or 24h',
    type: refused,
    when: 'the term is not a length from 1 minute to 24 hours',
});

export const lidRefused = new Mode({
    code: 'awake.lid-refused',
    repair: 'ask it again and give the rights when Spwn asks for them, or ask the keep-awake without --lid',
    type: refused,
    when: 'holding the lid closed runs `pmset` as root, and the one port of root did not give the rights, in the words that follow, so nothing ran: a keep-awake that held without the lid still holds, and one that held the lid was let go before the ask, as the sentence says',
});

export const lidNotHeld = new Mode({
    code: 'awake.lid-not-held',
    repair: 'ask the keep-awake without --lid, and keep the lid open',
    type: failed,
    when: 'the rights were given, and the Mac still did not let its lid close without sleep, so nothing holds it',
});

export const lidStillHeld = new Mode({
    code: 'awake.lid-still-held',
    repair: 'run `spwn awake off <machine>` again and give the rights when Spwn asks for them',
    type: failed,
    when: 'the keep-awake ended, but the Mac may still not sleep when its lid closes: letting it sleep again was refused or failed',
});

export const noBattery = new Mode({
    code: 'awake.no-battery',
    repair: 'ask the keep-awake without --battery',
    type: refused,
    when: 'the Mac has no battery, so it cannot be kept awake on one',
});

export const unplugged = new Mode({
    code: 'awake.unplugged',
    repair: 'plug the Mac in, or ask it with --battery',
    type: refused,
    when: 'the Mac draws from its battery, and unplugging ends a keep-awake not asked to stay on battery',
});

export const batteryLow = new Mode({
    code: 'awake.battery-low',
    repair: 'plug the Mac in, then ask it again',
    type: refused,
    when: 'the Mac draws from a battery at 20 % or less, which ends every keep-awake',
});

export const notKept = new Mode({
    code: 'awake.not-kept',
    repair: 'nothing to do: `spwn awake show <machine>` says it sleeps normally',
    type: refused,
    when: 'no keep-awake holds the Mac',
});

export const notAMac = new Mode({
    code: 'awake.not-a-mac',
    repair: 'keep the Mac it runs on awake: `spwn awake keep <mac> <term>`',
    type: refused,
    when: 'the machine has no power manager of a Mac: a machine that is no Mac sleeps and wakes with the Mac it runs on',
});

export const followsItsMac = new Mode({
    code: 'awake.follows-its-mac',
    repair: 'keep the Mac it runs on awake instead: `spwn awake keep "This Mac" <term>`',
    type: refused,
    when: 'the machine is a virtual machine a Mac runs: it sleeps and wakes with that Mac, so a keep-awake of its own would hold nothing',
});

export const unreadable = new Mode({
    code: 'awake.unreadable',
    repair: 'check that the Mac is running, then run it again',
    type: failed,
    when: 'the Mac did not say how it is powered, or what its clock says, as a Mac says it',
});

export const show = {
    answers: awake,
    errors: [followsItsMac, notAMac, unreadable],
    example: 'awake show this-mac',
    // value: its charge moves, its cable is pulled and a time it is kept until passes, all with no act.
    fresh: {
        after: [
            'awake.*',
            'extensions.*',
            'machinefile.*',
            'machines.*',
            'memory.reset',
            'plugins.*',
        ],
        most: 60,
    },
    inputs: {},
    mark: 'reads',
    name: 'awake.show',
    scope: 'never',
    summary: 'Say whether a Mac is kept from sleeping, until when, and how it is powered.',
} as const;

export const keep = {
    answers: awake,
    errors: [
        followsItsMac,
        outOfBounds,
        lidRefused,
        lidNotHeld,
        noBattery,
        unplugged,
        batteryLow,
        notAMac,
        unreadable,
    ],
    example: 'awake keep this-mac 4h',
    inputs: {
        for: {
            help: "how long, from 1m to 24h, as 30m or 4h, or until an hour of the Mac's day, as until 18:00",
            how: 'words',
        },
        lid: { help: 'stay awake with the lid closed', how: 'switch' },
        battery: { help: 'stay awake on battery', how: 'switch' },
    },
    mark: 'acts',
    name: 'awake.keep',
    scope: 'never',
    summary: 'Keep a Mac from sleeping when idle, for a term from one minute to a day.',
} as const;

export const off = {
    answers: awake,
    errors: [followsItsMac, notKept, lidStillHeld, notAMac, unreadable],
    example: 'awake off this-mac',
    inputs: {},
    mark: 'acts',
    name: 'awake.off',
    scope: 'never',
    summary: 'End the keep-awake of a Mac now, so it sleeps as it is set to.',
} as const;
