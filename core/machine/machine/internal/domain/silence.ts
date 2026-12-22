// value: the waits before a silent agent is asked again, in milliseconds, one more each time it stays silent, the last
// kept from then on.
export const backoff = [2000, 5000, 15_000, 60_000] as const;

// invariant: a Mac at its login window answers nothing until its owner logs in, so it is asked slowly and for as long
// as it stays silent: once a minute at most from its second silence, which finds a login within a minute of it. A
// probe is one word run by the guest's agent. It offers no password, so it uses none of the ten attempts macOS
// allows at its login window after a start, however long it goes on.
export const slowly = [15_000, 60_000] as const;

// value: a machine whose agent is silent: since when, how many times it was found so, and when it is asked again.
export type Silence = { readonly since: Date; readonly times: number; readonly next: number };

// value: the time of day a silence began, as the owner's clock says it, `HH:MM`.
export function clockOf(at: Date): string {
    return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

// invariant: whether a machine's agent answers is one fact per machine, never found again by every reading: a machine
// found silent stays so, and no reading of it runs, until its next wait has passed; each time it is found silent again
// the wait grows by `backoff`, its first silence kept. Any answer, a start or a stop forgets it.
export class Silences {
    readonly #clock: () => Date;
    readonly #held = new Map<string, Silence>();

    constructor(clock: () => Date) {
        this.#clock = clock;
    }

    // value: the silence of a machine whose wait has not passed yet; none when it may be asked.
    waiting(machine: string): Silence | undefined {
        const silence = this.#held.get(machine);
        return silence !== undefined && this.#clock().getTime() < silence.next
            ? silence
            : undefined;
    }

    // value: the silence of a machine just found silent, its wait grown.
    // An act that finds it silent before its wait has passed changes nothing of a slow one, so acts never bring the
    // next reading sooner nor push it away.
    found(machine: string, slow = false): Silence {
        const now = this.#clock();
        const was = this.#held.get(machine);
        if (slow && was !== undefined && now.getTime() < was.next) {
            return was;
        }
        const times = (was?.times ?? 0) + 1;
        const waits = slow ? slowly : backoff;
        const wait = waits[Math.min(times, waits.length) - 1] ?? 0;
        const silence = {
            next: now.getTime() + wait,
            since: was?.since ?? now,
            times,
        };
        this.#held.set(machine, silence);
        return silence;
    }

    forget(machine: string): void {
        this.#held.delete(machine);
    }
}
