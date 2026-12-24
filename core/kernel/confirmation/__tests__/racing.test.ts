import { unlessEnded } from '../racing.ts';

describe('racing', () => {
    test('a wait answers what came, or nothing once its signal ended first', async () => {
        // Given - a signal that has not ended, and one that ended
        const { signal } = new AbortController();
        const leaving = new AbortController();
        const never = Promise.withResolvers<string>().promise;

        // When - one wait is answered, one is left while it waits, and one starts after its signal ended
        const answered = await unlessEnded(signal, Promise.resolve('came'));
        const waiting = unlessEnded(leaving.signal, never);
        leaving.abort();
        const left = [await waiting, await unlessEnded(leaving.signal, never)];

        // Then - only the first has an answer
        expect([answered, ...left]).toStrictEqual(['came', undefined, undefined]);
    });

    test('what a wait answered is let go while its signal lives', async () => {
        // Given - one signal, and a hundred waits on it
        const { signal } = new AbortController();
        const kept: WeakRef<Uint8Array>[] = [];
        for (let at = 0; at < 100; at += 1) {
            const part = await unlessEnded(signal, Promise.resolve(new Uint8Array(1024)));
            kept.push(new WeakRef(part ?? new Uint8Array()));
        }

        // When - what nothing holds is collected
        await Bun.sleep(1);
        Bun.gc(true);

        // Then - next to none of their answers is left
        expect(signal.aborted).toBe(false);
        expect(kept.filter((one) => one.deref() !== undefined).length).toBeLessThan(10);
    });
});
