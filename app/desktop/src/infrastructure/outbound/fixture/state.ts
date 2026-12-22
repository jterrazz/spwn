import type { Operation } from '../../../application/fleet/model.ts';
import { RULES, UPKEEP_AT } from './history.ts';
import { MACHINES } from './machines.ts';
import type { Raw, When } from './shapes.ts';

// value: the instant the fixture's world is drawn at when its timer gives none: the proof harness's clock,
// value: 2026-12-13 10:00 UTC, at which the demo's references are recorded and both sides are drawn.
export const FIXED_NOW = Date.parse('2026-12-13T10:00:00Z');

// value: the instants the demo's values are said from (demo v9, util.js): its clock, when the silent machine last
// value: answered, when the old device was last seen, last night's 03:00, and when every check was last read.
export type Instants = {
    readonly away: number;
    readonly night: number;
    readonly now: number;
    readonly readPrograms: number;
    readonly silent: number;
};

// invariant: last night's 03:00 is taken in UTC, the zone the harness draws both sides in, so the world reads the same
// whatever zone the runner is in.
export function instantsAt(now: number): Instants {
    const date = new Date(now);
    date.setUTCHours(3, 0, 0, 0);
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

// value: an operation as the fixture runs it: its steps move, it ends, and it can be stopped.
export type Live = Writable<Operation> & { cancelled: boolean };

// value: what the fixture holds and its acts change, as the demo's `S` and `M` do.
export type Mutable = {
    awake: string | undefined;
    servers: Set<string>;
    calm: boolean;
    checking: Record<
        string,
        undefined | { readonly all: boolean; readonly ids: readonly string[] }
    >;
    extOverrides: Record<string, Record<string, string | undefined>>;
    extraDone: Set<string>;
    fixedProg: Record<string, string[]>;
    freed: boolean;
    image: boolean;
    machines: Record<string, Writable<Raw>>;
    operations: Live[];
    readAt: Record<string, number>;
    rules: boolean[];
    sequence: number;
    signed: boolean;
    upkeep: string;
};

export function fresh(calm: boolean): Mutable {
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
        servers: new Set(['web-server', 'studio-infrastructure']),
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
        rules: RULES.map((one) => one.on === 1),
        sequence: 0,
        signed: false,
        upkeep: UPKEEP_AT,
    };
}

export const hosts = (state: Mutable): readonly string[] =>
    Object.keys(state.machines).filter((id) => state.machines[id]?.kind === 'host');

export const kids = (state: Mutable, host: string): readonly string[] =>
    Object.keys(state.machines).filter((id) => state.machines[id]?.host === host);

export const everyOne = (state: Mutable): readonly string[] =>
    hosts(state).flatMap((host) => [host, ...kids(state, host)]);

export const nameOf = (state: Mutable, id: string): string => state.machines[id]?.name ?? id;

// value: an instant of the demo's tables on its clock.
export const instantOf = ([from, by]: When, at: Instants): number =>
    (from === 'night' ? at.night : at.now) + by;
