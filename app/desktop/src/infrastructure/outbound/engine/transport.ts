import { ENGINE_ACTS } from '../../../application/fleet/commands.ts';
import type { Pending, Waiting } from '../../../application/fleet/read.ts';
import type { Timer, Word } from './watched.ts';

export type Request = {
    readonly call: string;
    readonly input: Readonly<Record<string, unknown>>;
    readonly word?: Word;
    readonly stuck?: Stuck;
};
// value: an act that may wait for a person, for good: what is `said` of it once it lasts, and what is said once the
// value: window has `left` it, which stops nothing; `away` is told then.
type Stuck = {
    readonly away?: (() => void) | undefined;
    readonly left: string;
    readonly said: string;
};
export type Waits = ReturnType<typeof waitsOf>;

// value: how often a lost engine may wake the polls: a watch that ends after each document loses its stream every second.
const AT_MOST_EVERY = 10_000;

export const instant = (timer: Timer): number => timer.now?.().getTime() ?? Date.now();

// value: who is told that the engine is gone, and how often.
function lossesOf() {
    const breaks = new Set<(lost: number) => void>();
    let told: number | undefined;
    let lost = 0;
    let owed = false;
    // invariant: any call told the engine is gone tells the polls, which would otherwise rest on their last good answer.
    // invariant: they are told at most once in a while, and a loss heard in between is told at its end, never dropped.
    function broke(timer: Timer) {
        lost = instant(timer);
        tell(timer);
    }
    function tell(timer: Timer) {
        const now = instant(timer);
        const left = told === undefined ? 0 : told + AT_MOST_EVERY - now;
        if (left > 0) {
            if (!owed) {
                owed = true;
                timer.after(left, () => {
                    owed = false;
                    tell(timer);
                });
            }
            return;
        }
        told = now;
        for (const then of breaks) {
            then(lost);
        }
    }
    function onBreak(then: (lost: number) => void) {
        breaks.add(then);
        return () => {
            breaks.delete(then);
        };
    }
    return { broke, onBreak };
}

// invariant: one notice per request, independent of how many pages, charts or overlays use it.
// invariant: only dates survive the request, never answers or approval words.
export function waitsOf() {
    const dates = new Map<string, number>();
    const waits = new Map<symbol, { key: string | symbol; read: Pending }>();
    const listeners = new Set<() => void>();
    function current(except: readonly string[] = []) {
        const all = [...waits.values()].filter(({ read }) => !except.includes(read.call ?? ''));
        const first =
            all.find((one) => typeof one.key === 'symbol') ??
            all.find((one) => one.read.retry) ??
            all[0];
        const act = all.find((one) => one.read.acting !== undefined)?.read;
        if (!first?.read.retry) {
            return first?.read;
        }
        const same = all.filter((one) => one.key === first.key);
        return {
            ...first.read,
            ...(act && { acting: act.acting, leave: act.leave }),
            retry: () => {
                for (const one of same) {
                    one.read.retry?.();
                }
            },
        };
    }
    const waiting: Waiting = (heard, except) => {
        const listener = () => {
            heard(current(except));
        };
        listeners.add(listener);
        listener();
        return () => {
            listeners.delete(listener);
        };
    };
    function update(id: symbol, key: string | symbol, read?: Pending) {
        if (read) {
            waits.set(id, { key, read });
        } else if (!waits.delete(id)) {
            return;
        }
        for (const listener of listeners) {
            listener();
        }
    }
    return { ...lossesOf(), dates, update, waiting };
}

// value: the calls of the engine's acts that only look.
const LOOKS = new Set(['checks.run', 'devices.reach']);

export function acts({ call, input, word }: Request): boolean {
    if (word?.planned === true) {
        return false;
    }
    if (call === 'machinefile.apply') {
        return (
            input.remove !== 'true' ||
            input.seen !== undefined ||
            Object.keys(word ?? {}).length > 0
        );
    }
    // invariant: a link asked with no word on purpose is its plan, which the door marks so; any other link is an act.
    if (call === 'devices.link' && word !== undefined) {
        return Object.keys(word).length > 0;
    }
    return (
        call === 'permissions.tell' ||
        call === 'setup.init' ||
        (ENGINE_ACTS.has(call) && !LOOKS.has(call))
    );
}
