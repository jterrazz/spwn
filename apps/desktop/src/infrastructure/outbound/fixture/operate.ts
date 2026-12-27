import type { Answer, Progress, Ran } from '../../../application/fleet/gateway.ts';
import type { Call, Operation } from '../../../application/fleet/model.ts';
import { dur } from '../../../application/fleet/said.ts';
import type { Timer } from '../engine/watched.ts';
import { checksOf } from './checks.ts';
import { nameOf } from './state.ts';
import type { Instants, Live, Mutable } from './state.ts';

// value: what an act runs with: the call and the owner's answer, the fixture's state and instants, how it tells a
// value: change, and the clock its steps run on.
export type Running = {
    readonly answer: Answer;
    readonly at: Instants;
    readonly call: Call;
    readonly changed: () => void;
    readonly now: () => number;
    readonly progress?: Progress | undefined;
    readonly state: Mutable;
    readonly timer: Timer;
};

export type Step = readonly [name: string, usual: number];

// value: each operation's named steps and their usual durations.
export const STEPS: Readonly<Record<string, readonly Step[]>> = {
    restart: [
        ['Asking it to shut down', 1200],
        ['Starting the machine', 1100],
        ['Waiting for it to answer', 2200],
    ],
    spawn: [
        ['The system image', 900],
        ['Boot', 2000],
        ['Its agent', 2400],
        ['Its checks', 2200],
    ],
    start: [
        ['Starting the machine', 1100],
        ['Waiting for it to answer', 2400],
        ['Making the connection safe', 900],
    ],
    stop: [
        ['Asking it to shut down', 1500],
        ['Turning it off', 900],
    ],
};

export const text = (call: Call, key: string): string => {
    const value = call.inputs[key];
    return typeof value === 'string' ? value : (value ?? []).join(',');
};

export const list = (call: Call, key: string): readonly string[] => {
    const value = call.inputs[key];
    return typeof value === 'string' ? [value] : (value ?? []);
};

// value: an operation to run: what it is made on, its label while it runs, the past verb of its live line, its steps,
// value: what it changes once done, whether it may be cancelled, and whether it spawns its target.
export type Planned = {
    readonly cancellable?: boolean;
    readonly done?: () => void;
    readonly label: string;
    readonly past: string;
    readonly says?: string;
    // value: the page its first step waits at, told while it waits.
    readonly shown?: Operation['shown'];
    readonly spawn?: boolean;
    readonly steps: readonly Step[];
    readonly target: string;
};

// value: the live line of an operation that ended, after so many milliseconds.
function endOf({ state }: Running, { past, target }: Planned, lasted: number): string {
    const on = state.machines[target] === undefined ? target : nameOf(state, target);
    return `${past} ${on} in ${dur(lasted)}`;
}

// invariant: an operation runs its steps one after the other on the fixture's clock, each for its usual duration,
// then runs what it changes and says its live line ("Stopped domekitchen-linux in 2.4 s"); a cancelled one stops
// where it is and changes nothing more.
export async function operate(run: Running, planned: Planned): Promise<Ran> {
    const { changed, now, progress, state, timer } = run;
    const { cancellable = false, done, label, says, shown, spawn = false, steps, target } = planned;
    state.sequence += 1;
    const operation: Live = {
        cancellable,
        cancelled: false,
        id: String(state.sequence),
        label,
        spawn,
        started: now(),
        step: 0,
        stepStarted: now(),
        steps: steps.map(([name, usual]) => ({ name, usual })),
        target,
        ...(shown === undefined ? {} : { shown }),
    };
    const told = (): void => {
        changed();
        if (shown !== undefined) {
            progress?.({ ...operation }, 0);
        }
    };
    state.operations.push(operation);
    told();
    return await new Promise((resolve) => {
        const next = (): void => {
            if (operation.cancelled) {
                resolve({ cancelled: true, kind: 'refused', said: `${label} was stopped` });
                return;
            }
            if (operation.step >= steps.length) {
                operation.ended = now();
                done?.();
                operation.said = says ?? endOf(run, planned, operation.ended - operation.started);
                changed();
                resolve({ kind: 'done', said: operation.said });
                return;
            }
            timer.after(steps[operation.step]?.[1] ?? 0, () => {
                operation.step += 1;
                Reflect.deleteProperty(operation, 'shown');
                operation.stepStarted = now();
                if (operation.step < steps.length && !operation.cancelled) {
                    told();
                }
                next();
            });
        };
        next();
    });
}

export const said = (line: string): Ran => ({ kind: 'done', said: line });

// value: a check reread: its settings are checking for a while, then read again now (main.js `doneCheck`).
export async function check(
    run: Running,
    machine: string,
    ids: 'all' | readonly string[],
    ms: number,
): Promise<Ran> {
    const { changed, now, state, timer } = run;
    state.checking[machine] = { all: ids === 'all', ids: ids === 'all' ? [] : ids };
    changed();
    return await new Promise((resolve) => {
        timer.after(ms, () => {
            state.checking[machine] = undefined;
            if (ids === 'all') {
                state.readAt[machine] = now();
            } else {
                for (const id of ids) {
                    state.readAt[`${machine}:${id}`] = now();
                }
            }
            const checks = checksOf(state, run.at, machine);
            changed();
            resolve({
                kind: 'done',
                said: `Checked ${machine}: ${checks.filter((one) => one.state === 'pass').length} of ${checks.length} pass`,
            });
        });
    });
}
