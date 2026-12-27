// value: the one place root is held on a host: taken by one plan at a time, the others waiting in the order they
// asked, each until it is given the hold or its signal is aborted, whichever comes first.
export class Held {
    #taken = false;
    readonly #waiting: (() => void)[] = [];

    // invariant: a hold is given once: to the first who asks while none holds it, or, when it is let go, to the first
    // still waiting; one whose signal ends while it waits leaves the queue and is refused with the signal's reason.
    async take(signal: AbortSignal): Promise<void> {
        if (!this.#taken) {
            this.#taken = true;
            return;
        }
        if (signal.aborted) {
            throw signal.reason;
        }
        const { promise, reject, resolve } = Promise.withResolvers<undefined>();
        const given = (): void => {
            signal.removeEventListener('abort', ended);
            resolve(undefined);
        };
        const ended = (): void => {
            const at = this.#waiting.indexOf(given);
            if (at !== -1) {
                this.#waiting.splice(at, 1);
            }
            reject(signal.reason);
        };
        signal.addEventListener('abort', ended, { once: true });
        this.#waiting.push(given);
        await promise;
    }

    release(): void {
        const next = this.#waiting.shift();
        if (next === undefined) {
            this.#taken = false;
            return;
        }
        next();
    }
}
