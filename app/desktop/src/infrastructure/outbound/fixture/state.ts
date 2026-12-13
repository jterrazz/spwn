import type { Need, Operation } from '../../../application/fleet/model.ts';
import { hm, plural } from '../../../application/fleet/said.ts';
import { driftOf } from './checks.ts';
import { MACHINES, rulesAt, UPKEEP_AT } from './data.ts';
import type { Raw } from './data.ts';

// value: the hour the fixture's world is drawn at: 2026-12-13 14:00 in the clock of the page that draws it, the hour
// value: the demo's references are recorded at.
export const FIXED_NOW = Date.parse('2026-12-13T14:00:00');

// value: the instants the demo's values are said from (demo v9, util.js): its clock, when the silent machine last
// value: answered, when the old device was last seen, last night's 03:00, and when every check was last read.
export type Instants = {
    readonly away: number;
    readonly night: number;
    readonly now: number;
    readonly readPrograms: number;
    readonly silent: number;
};

export function instantsAt(now: number): Instants {
    const date = new Date(now);
    date.setHours(3, 0, 0, 0);
    const three = date.getTime();
    return {
        away: now - 3 * 86_400_000,
        night: now - three < 2 * 3_600_000 ? three - 86_400_000 : three,
        now,
        readPrograms: now - 2 * 60_000,
        silent: now - 92 * 60_000,
    };
}

type Writable<T> = { -readonly [K in keyof T]: T[K] };

// value: what the fixture holds and its acts change, as the demo's `S` and `M` do.
export type Mutable = {
    awake: string | undefined;
    calm: boolean;
    checking: Record<string, { readonly all: boolean; readonly ids: readonly string[] }>;
    extOverrides: Record<string, Record<string, string | undefined>>;
    extraDone: Set<string>;
    fixedProg: Record<string, string[]>;
    freed: boolean;
    image: boolean;
    machines: Record<string, Writable<Raw>>;
    operations: Operation[];
    readAt: Record<string, number>;
    rules: boolean[];
    sequence: number;
    signed: boolean;
    upkeep: string;
};

export function fresh(calm: boolean, at: Instants): Mutable {
    const machines = Object.fromEntries(
        Object.entries(MACHINES).map(([id, raw]) => {
            const copy: Writable<Raw> = { ...raw };
            if (calm) {
                if (copy.reach !== undefined) {
                    copy.reach = 'ok';
                }
                if (copy.agent === 'silent') {
                    copy.agent = 'ok';
                }
            }
            return [id, copy];
        }),
    );
    return {
        awake: '18:00',
        calm,
        checking: {},
        extOverrides: {},
        extraDone: new Set(),
        fixedProg: {},
        freed: false,
        image: false,
        machines,
        operations: [],
        readAt: {},
        rules: rulesAt(at).map((one) => one.on === 1),
        sequence: 0,
        signed: false,
        upkeep: UPKEEP_AT,
    };
}

export const hosts = (state: Mutable): readonly string[] =>
    Object.keys(state.machines).filter((id) => state.machines[id]?.kind === 'host');

export const kids = (state: Mutable, host: string): readonly string[] =>
    Object.keys(state.machines).filter((id) => state.machines[id]?.host === host);

export const everyOne = (state: Mutable): readonly string[] => hosts(state).flatMap((host) => [host, ...kids(state, host)]);

export const nameOf = (state: Mutable, id: string): string => state.machines[id]?.name ?? id;

// value: how many of a machine's differing programs an apply would change: every one, as no pick is kept here.
const applyCount = (state: Mutable, at: Instants, id: string): number => driftOf(state, at, id).length;

// value: what needs the owner, the subject first, one verb or the place where it is fixed, sorted by consequence
// value: (demo v9, state.js `needs`).
export function needsOf(state: Mutable, at: Instants): readonly Need[] {
    if (state.calm) {
        return [];
    }
    const all: Need[] = [];
    const silent = state.machines['tmp-desktop1-build'];
    if (silent?.agent === 'silent' && silent.vm === 'running') {
        all.push({
            band: 'now',
            id: 'silent',
            machine: 'tmp-desktop1-build',
            resolution: { call: { inputs: { name: 'tmp-desktop1-build' }, name: 'machines.restart' }, kind: 'act', verb: 'Restart…' },
            sentence: `Spwn has not heard from it since ${hm(at.silent)}. A restart usually fixes this.`,
            text: 'stopped answering',
        });
    }
    if (!state.signed && state.machines['development-linux'] !== undefined) {
        all.push({
            band: 'now',
            id: 'github',
            machine: 'development-linux',
            resolution: { call: { inputs: { account: 'github', on: 'development-linux' }, name: 'accounts.sign-in' }, kind: 'act', verb: 'Sign in…' },
            sentence: 'Since yesterday, pushing code from it fails.',
            text: 'signed out of GitHub',
        });
    }
    if (!state.freed) {
        all.push({
            alternative: { label: 'See what', route: 'machine/mac-mini/storage' },
            band: 'now',
            id: 'disk',
            machine: 'mac-mini',
            resolution: {
                call: { inputs: { device: 'mac-mini', image: 'macos-sequoia-base', leftovers: 'yes' }, name: 'storage.free' },
                kind: 'act',
                verb: 'Free space…',
            },
            sentence: '41 GB can be freed: an unused system image and a leftover disk.',
            text: 'its disk is 86 % full',
        });
    }
    if (state.machines['development-macos'] !== undefined) {
        const differ = driftOf(state, at, 'development-macos').length;
        if (differ > 0) {
            all.push({
                alternative: { label: 'See what differs', route: 'machine/development-macos/machinefile' },
                band: 'will',
                id: 'drift',
                machine: 'development-macos',
                resolution: {
                    call: { inputs: { machines: ['development-macos'] }, name: 'machinefile.apply' },
                    kind: 'act',
                    verb: `Apply ${plural(applyCount(state, at, 'development-macos'), 'change')}…`,
                },
                sentence: 'Node is behind and xcodes is missing.',
                text: `${plural(differ, 'program')} differ`,
            });
        }
    }
    if (!state.image) {
        all.push({
            band: 'will',
            id: 'img',
            machine: 'mac-mini',
            resolution: { call: { inputs: { image: 'macos-tahoe-base' }, name: 'images.update' }, kind: 'act', verb: 'Update…' },
            sentence: 'New machines would start 9 days behind. No existing machine changes.',
            text: 'its macOS system image is 9 days old',
        });
    }
    all.push({
        band: 'will',
        id: 'os',
        machine: 'macbook-pro',
        resolution: { kind: 'place', where: 'In System Settings › General › Software Update' },
        sentence: 'Spwn does not install macOS updates.',
        text: 'macOS 26.2 waits to be installed',
    });
    if (state.machines['tmp-bench4']?.life === 'temporary') {
        all.push({
            band: 'wait',
            id: 'bench',
            machine: 'tmp-bench4',
            resolution: { call: { inputs: { name: 'tmp-bench4' }, name: 'machines.keep' }, kind: 'act', verb: 'Keep it…' },
            sentence: 'A build bench older than a day is deleted by Nightly upkeep.',
            text: `deleted tonight at ${state.upkeep}`,
        });
    }
    return all;
}
