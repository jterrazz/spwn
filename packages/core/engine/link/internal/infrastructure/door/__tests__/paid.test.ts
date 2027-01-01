import { background } from '../../../../../../kernel/confirmation/context.ts';
import { guarded, time } from '../guarded.ts';
import type { Given } from '../guarded.ts';
import { guest } from '../guest.ts';
import type { Inward } from '../inward.ts';
import { paid } from '../paid.ts';
import { Held } from './support/held.ts';
import { library } from './support/library.ts';
import { line, sshd } from './support/sshd.ts';

// value: a program whose time passes only as it reads, or as all its connections wait.
function program() {
    let at = 0;
    const waits: { readonly act: () => void; readonly until: number }[] = [];
    const given = time(
        () => at,
        (act, ms) => {
            waits.push({ act, until: at + ms });
        },
    );
    return {
        given,
        passes: (ms: number): void => {
            at += ms;
        },
        runs: (ms: number) => {
            while (at < ms) {
                waits.sort((one, other) => one.until - other.until);
                const next = waits.shift();
                at = Math.max(at, next?.until ?? ms);
                next?.act();
            }
        },
        waits,
    };
}

// value: a door of that program flooded with more than it ever reads, a kilobyte of it read in a tenth of a
// millisecond; the time its reading took, in milliseconds.
function flooded({ given, passes }: ReturnType<typeof program>, who = 'honest') {
    const took = { ms: 0 };
    const { client, protocol, stream } = library((_data, from, to) => {
        const ms = (to - from) / 10_240;
        took.ms += ms;
        passes(ms);
    });
    const door = guarded(client, stream, { brings: 'door', time: given, who });
    return {
        comes: () => {
            protocol.parse(Buffer.alloc(1), 0, 1e9);
        },
        door,
        took,
    };
}

// value: a connection of a machine each write of which takes that long, and how many times it was closed.
function costly({ passes }: ReturnType<typeof program>, door: Given, ms: number) {
    const closed: true[] = [];
    const connection: Inward = {
        close: () => {
            closed.push(true);
        },
        drained: async () => {
            await Promise.resolve();
        },
        read: async () => await Promise.resolve(new Uint8Array(0)),
        write: () => {
            passes(ms);
        },
    };
    return { closed, connection: paid(connection, door) };
}

// value: what a wait that still stands says of itself.
async function held(): Promise<string> {
    await Bun.sleep(5);
    return 'held';
}

// value: how long a guest that connects to its door is waited for once something was written to it, each look at the
// clock taking two hundred milliseconds meanwhile; a session is said to cross it, or not.
async function written(carries: boolean): Promise<readonly number[]> {
    const clock = { at: 0, slow: 0 };
    const asked: number[] = [];
    const now = (): number => {
        clock.at += clock.slow;
        return clock.at;
    };
    const given = time(now, (then, ms) => {
        asked.push(Math.round(ms));
        queueMicrotask(then);
    });
    const at = { socketPath: '/home/admin/door/pipe.sock' };
    const { fingerprint, on } = sshd(
        () => undefined,
        (protocol) => {
            protocol.openssh_forwardedStreamLocal(1000, 2 ** 21, 32_768, at);
        },
    );
    const { far, near } = await line();
    on(far);
    const login = { brings: 'door', fingerprint, time: given, user: 'admin' } as const;
    const shell = await guest(background(), near, new Held().key, login);
    const taken = Promise.withResolvers<Parameters<Parameters<typeof shell.inward>[2]>[0]>();
    await shell.inward(background(), at.socketPath, taken.resolve);
    const connection = await taken.promise;
    if (carries) {
        connection.carries?.();
    }
    clock.slow = 200;
    connection.write(new Uint8Array(1));
    clock.slow = 0;
    await connection.drained();
    shell.close();
    return asked;
}

// invariant: the door of a machine has the share of a command while a session the engine allowed crosses it, and only
// then, in both directions, so a copy keeps its rate and a flood beside it cannot take it.
describe('paid', () => {
    test.each([
        { beside: [], least: 0.49, most: 0.6, what: 'alone has half of the time' },
        { beside: [false, false, false], least: 0.49, most: 0.6, what: 'loses nothing to doors' },
        { beside: [true], least: 0.3, most: 0.5, what: 'keeps its part beside a hostile session' },
    ])('a session $what', ({ beside, least, most }) => {
        // Given - a door that carries a session, and hostile ones beside it
        const turned = program();
        const honest = flooded(turned);
        honest.door.carries();
        const hostile = beside.map((carries, at) => {
            const one = flooded(turned, `hostile ${String(at)}`);
            if (carries) {
                one.door.carries();
            }
            return one;
        });

        // When - bytes come on all of them for ten seconds
        for (const { comes } of [...hostile, honest]) {
            comes();
        }
        turned.runs(10_000);

        // Then - the honest one was read for that part of the time
        expect(honest.took.ms / 10_000).toBeWithin(least, most);
    });

    test('a door has a tenth of the time again once its last session is over', () => {
        // Given - a door two sessions crossed, one ended twice
        const turned = program();
        const { comes, door, took } = flooded(turned);
        const [one, other] = [door.carries(), door.carries()];
        one();
        one();
        other();

        // When - bytes come on it for ten seconds
        comes();
        turned.runs(10_000);

        // Then - a tenth of them was spent on it
        expect(took.ms / 10_000).toBeWithin(0.09, 0.12);
    });

    test('a session stays one while another of its door is open', () => {
        // Given - a door two sessions cross, one of them over
        const turned = program();
        const { comes, door, took } = flooded(turned);
        const first = door.carries();
        door.carries();
        first();

        // When - bytes come on it for ten seconds
        comes();
        turned.runs(10_000);

        // Then - half of them was spent on it
        expect(took.ms / 10_000).toBeWithin(0.49, 0.6);
    });

    test('what is written to a machine is paid for before it is drained', async () => {
        // Given - a door whose connection takes sixty milliseconds to write anything
        const turned = program();
        const { door } = flooded(turned);
        const { connection } = costly(turned, door, 60);

        // When - something is written, and waited for
        connection.write(new Uint8Array(1));
        const waiting = connection.drained();
        const before = await Promise.race([waiting, held()]);
        turned.runs(200);
        const after = await Promise.race([waiting, held()]);

        // Then - it was held a hundred milliseconds, past a burst of fifty
        expect([before, after]).toStrictEqual(['held', undefined]);
    });

    test('a connection closed while it pays waits for nothing more', async () => {
        // Given - a write not paid for
        const turned = program();
        const { door } = flooded(turned);
        const { closed, connection } = costly(turned, door, 60);
        connection.write(new Uint8Array(1));
        const waiting = connection.drained();

        // When - it is closed, and no time passes
        connection.close();

        // Then - the wait ends
        await expect(waiting).resolves.toBeUndefined();
        expect(closed).toHaveLength(1);
    });

    test('a guest over a real connection is paid for so, by what crosses it', async () => {
        // Given - a guest that connects to its door

        // When - something is written to it, with no session, then with one
        const without = await written(false);
        const within = await written(true);

        // Then - a door waits the longest there is, and a session what half of the time buys
        expect([without, within]).toStrictEqual([[800], [500]]);
    });
});
