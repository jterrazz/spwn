import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { code, owned } from '../../../__tests__/machine/owned.ts';
import { awake } from '../../../internal/infrastructure/own/boot.ts';
import { LateError } from '../../../internal/infrastructure/own/late.ts';

const context = background();
const name = 'build-dev';

// value: a guest just started, what its agent answers one `true` after another, the last one kept, and the wait for it.
async function starting(boot: number, answers: readonly (() => Promise<{ exit: number }>)[]) {
    const technology = new Technology({ name });
    await technology.boot(context, name, []);
    const host = owned(technology, inProcess());
    const opened = await host.open(context);
    let asks = 0;
    technology.inside = async () => {
        const answer = answers[Math.min(asks, answers.length - 1)];
        asks += 1;
        return { exit: 0, ...(await answer?.()), output: '' };
    };
    return {
        asks: () => asks,
        technology,
        wait: async (asked = context) => {
            await awake(asked, { boot }, { name, opened });
        },
    };
}

const refuses = async () => await Promise.resolve({ exit: 1 });
const fails = async () => await Promise.reject(new Error('no socket yet'));
const answered = async () => await Promise.resolve({ exit: 0 });

describe('awake', () => {
    test('a guest slow to start is asked again until its agent answers', async () => {
        // Given - an agent that is not there, then refuses, then answers
        const guest = await starting(5000, [fails, refuses, answered]);

        // When - it is waited for
        const waited = await code(guest.wait());

        // Then - the third ask is the last
        expect([waited, guest.asks()]).toStrictEqual(['', 3]);
    });

    test('a guest that never answers is late once its boot is spent', async () => {
        // Given - an agent that refuses each ask
        const guest = await starting(50, [refuses]);

        // When - it is waited for
        const why = await guest.wait().catch((error: unknown) => error);

        // Then - it is said not started, never that it answered
        expect(LateError.in(why)?.message).toContain('did not finish starting');
    });

    test('a cancel ends the wait while an ask is held', async () => {
        // Given - an agent that holds the ask, and a person who cancels then
        const [asked, cancel] = withCancel(context);
        const guest = await starting(60_000, [
            async () => {
                cancel();
                return await Promise.reject(new Error('the ask was cut'));
            },
        ]);

        // When - it is waited for
        const why = await guest.wait(asked).catch((error: unknown) => error);

        // Then - nothing is asked again, and the guest is not said late
        expect([guest.asks(), why instanceof Error, LateError.in(why)]).toStrictEqual([
            1,
            true,
            undefined,
        ]);
    });

    test('a guest that ended is not waited for', async () => {
        // Given - a guest off
        const guest = await starting(60_000, [answered]);
        await guest.technology.stop(context, name);

        // When - it is waited for
        const waited = await code(guest.wait());

        // Then - it is said at once
        expect([waited, guest.asks()]).toStrictEqual(['hypervisor.halted', 0]);
    });
});
