import type { Timer } from '../../../composition.ts';

// value: a clock of the proof that stands still at zero: each timer it is asked for waits until the proof rings it, or
// until the signal it is handed is aborted; it says each time it was asked to ring at.
export class Alarm implements Timer {
    readonly asked: number[] = [];
    readonly #rings: (() => void)[] = [];

    readonly now = (): number => 0;

    readonly timer = async (at: number, cancelled?: AbortSignal): Promise<void> => {
        this.asked.push(at);
        const { promise, resolve } = Promise.withResolvers<undefined>();
        this.#rings.push(() => {
            resolve(undefined);
        });
        cancelled?.addEventListener(
            'abort',
            () => {
                resolve(undefined);
            },
            { once: true },
        );
        if (cancelled?.aborted === true) {
            resolve(undefined);
        }
        await promise;
    };

    ring(): void {
        for (const ring of this.#rings.splice(0)) {
            ring();
        }
    }
}
