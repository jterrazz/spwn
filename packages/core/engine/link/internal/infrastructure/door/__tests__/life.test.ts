import { once } from 'node:events';
import { Duplex } from 'node:stream';

import { background, withCancel } from '../../../../../../kernel/confirmation/context.ts';
import { UnansweredError } from '../../../application/gateway/transport.ts';
import { dialing } from '../dial.ts';
import { answer } from '../door.ts';
import { guest } from '../guest.ts';
import type { Shell } from '../guest.ts';
import { Life, usual } from '../life.ts';
import type { Pulse } from '../life.ts';
import { SilentError } from '../silent.ts';
import { book, Held, outcome } from './support/held.ts';
import { brisk, byHand, line, stood } from './support/sshd.ts';
import type { Line } from './support/sshd.ts';

const none = new Uint8Array();
const most = 1024;

async function dialed(pulse: Pulse): Promise<{
    begun: Promise<true>;
    hush: () => void;
    on: Line;
    shell: Shell;
}> {
    const { begun, fingerprint, hush, on } = await stood();
    const login = { fingerprint, pulse, user: 'admin' };
    const shell = await guest(background(), on.near, new Held().key, login);
    return { begun, hush, on, shell };
}

// value: a stream that hands on nothing and takes what it is written only as the proof lets it.
function stalled(): { let: () => void; stream: Duplex } {
    const taken: (() => void)[] = [];
    const stream = new Duplex({
        read: () => undefined,
        write: (_chunk, _encoding, done) => {
            taken.push(done);
        },
    });
    return { let: () => taken.shift()?.(), stream };
}

describe('life', () => {
    test('a command on a guest gone without closing ends, and the next one asked is answered at once', async () => {
        // Given - a guest that runs a command which never ends
        const { begun, on, shell } = await dialed(brisk);
        const running = outcome(shell.run(background(), ['sleep'], none, most));
        await begun;

        // When - the guest is gone and closes nothing, then a second command is asked
        on.cut();
        const said = await running;
        const next = await outcome(shell.run(background(), ['true'], none, most));

        // Then - both say the machine stopped answering
        expect([said, next]).toStrictEqual([expect.any(SilentError), said]);
        expect(String(said)).toContain('the machine stopped answering');
        expect(on.near.destroyed).toBe(true);
    });

    test('a copy to a guest gone without closing ends, and lets go of what it was reading', async () => {
        // Given - a copy with no end, onto a guest that takes it
        const { begun, on, shell } = await dialed(brisk);
        const letGo = Promise.withResolvers<string>();
        async function* film(): AsyncGenerator<Uint8Array> {
            try {
                for (;;) {
                    yield await Promise.resolve(new Uint8Array(32_768));
                }
            } finally {
                letGo.resolve('let go');
            }
        }
        const copying = outcome(shell.run(background(), ['cat'], film(), most));
        await begun;

        // When - the guest is gone and closes nothing
        on.cut();
        const ended = await copying;
        const source = await letGo.promise;

        // Then - the copy says so, and its source is let go
        expect(ended).toBeInstanceOf(SilentError);
        expect(source).toBe('let go');
    });

    test('a command cancelled before a guest gone opens its session ends at once', async () => {
        // Given - a guest gone, under a sign of life too slow to say so, and a command asked of it
        const { on, shell } = await dialed(usual);
        on.cut();
        const [context, cancel] = withCancel(background());
        const running = outcome(shell.run(context, ['true'], none, most));

        // When - it is cancelled
        cancel();
        const ended = await running;

        // Then - it is answered as cut
        expect(ended).toMatchObject({ name: 'CutError' });
        on.near.destroy();
    });

    test('an act asked of a far Mac gone without closing is unanswered, and says why', async () => {
        // Given - a far Mac whose door never ends the act it began
        const [mini, studio] = [new Held(), new Held()];
        const on = await line();
        const began = Promise.withResolvers<Uint8Array>();
        const doing = Promise.withResolvers<Uint8Array>();
        const door = {
            key: mini.key,
            recognize: book(studio),
            serve: async () => {
                began.resolve(none);
                return await doing.promise;
            },
        };
        const answered = outcome(answer(door, background(), on.far));
        const way = await dialing(brisk)(background(), on.near, studio.key, mini.fingerprint);
        const sent = outcome(way.send(background(), Buffer.from('an act')));
        await began.promise;

        // When - that Mac is gone and closes nothing
        on.cut();

        // Then - nobody knows whether the act was done, and the far Mac is said silent
        const said = await sent;
        expect(said).toBeInstanceOf(UnansweredError);
        expect(String(said)).toContain('the Mac stopped answering');
        doing.resolve(none);
        on.far.destroy();
        await answered;
    });

    test('a guest whose command is silent past five limits, and one gone for half of one, are never cut', async () => {
        // Given - a guest that runs a silent command, asked for signs of life, and looked at by hand
        const { look, pulse } = byHand();
        const { begun, hush, on, shell } = await dialed({ ...pulse, every: brisk.every });
        const looked = (times: number): void => {
            for (let looks = 0; looks < times; looks += 1) {
                look(brisk.every);
            }
        };
        const running = shell.run(background(), ['quiet'], none, most);
        await begun;

        // When - each sign of life comes one look short of the limit, and its line is dead twice for half of it
        for (let signs = 0; signs < 6; signs += 1) {
            await once(on.near, 'data');
            looked(usual.most - 1);
        }
        for (const half of [usual.most / 2, usual.most / 2]) {
            await once(on.near, 'data');
            on.cut();
            looked(half);
            on.mend();
        }
        hush();
        const ended = await running;

        // Then - the command ends as it chose to
        expect(ended).toMatchObject({ exit: 0 });
        on.near.destroy();
    });

    test('a Mac that slept past the limit asks anew, and says a guest gone only after it', () => {
        // Given - a silent guest one look short of its limit
        const { look, pulse } = byHand();
        const { stream } = stalled();
        const life = new Life(stream, 'the machine', pulse);
        for (let looks = 1; looks < usual.most; looks += 1) {
            look();
        }

        // When - the Mac sleeps an hour and wakes, stays one look short of the limit again, then reaches it
        look(3_600_000);
        for (let looks = 1; looks < usual.most; looks += 1) {
            look();
        }
        const woken = life.why();
        look();

        // Then - the sleep was no silence, and the silence after it was
        expect(woken).toBeUndefined();
        expect(life.why()).toBeInstanceOf(SilentError);
        expect(stream.destroyed).toBe(true);
    });

    test('a connection that closed by itself is looked at no more, and is not said gone', async () => {
        // Given - a living connection, whose next look is to come
        const { pulse, waits } = byHand();
        const { stream } = stalled();
        const life = new Life(stream, 'the machine', pulse);
        const before = waits();

        // When - it closes as it should
        const closed = once(stream, 'close');
        stream.destroy();
        await closed;

        // Then - the look to come was called off
        expect([before, waits(), life.why()]).toStrictEqual([true, false, undefined]);
    });

    test('a Mac that dialed and vanished is let go of by the door, which says why', async () => {
        // Given - a door a Mac dialed, both keys proved
        const [mini, studio] = [new Held(), new Held()];
        const on = await line();
        const door = { key: mini.key, pulse: brisk, recognize: book(studio) };
        const answered = outcome(answer(door, background(), on.far));
        await dialing(usual)(background(), on.near, studio.key, mini.fingerprint);

        // When - that Mac is gone and closes nothing
        on.cut();
        const ended = await answered;

        // Then - the door lets its connection go
        expect(ended).toBeInstanceOf(SilentError);
        expect(on.far.destroyed).toBe(true);
        on.near.destroy();
    });

    test('a line that only takes a big copy, slowly, is living, and gone once it takes no more', () => {
        // Given - a line full of a copy, over which nothing comes back
        const { look, pulse } = byHand();
        const { let: lets, stream } = stalled();
        const life = new Life(stream, 'the machine', pulse);
        for (let part = 0; part < 6; part += 1) {
            stream.write(new Uint8Array(1024));
        }

        // When - it takes a part each seven looks, then none for a whole limit
        for (let looks = 1; looks <= 35; looks += 1) {
            if (looks % 7 === 0) {
                lets();
            }
            look();
        }
        const taking = life.why();
        for (let looks = 0; looks < usual.most; looks += 1) {
            look();
        }

        // Then - it was living while it took any, and is gone after
        expect(taking).toBeUndefined();
        expect(life.why()).toBeInstanceOf(SilentError);
    });

    test('a connection this Mac let go of is destroyed one look later, whatever the other side holds open', () => {
        // Given - a guest that never answers an end
        const { look, pulse } = byHand();
        const { stream } = stalled();
        const life = new Life(stream, 'the machine', pulse);

        // When - it is let go of, then looked at once
        life.leave();
        const before = stream.destroyed;
        look();

        // Then - it stood for that time, and is gone
        expect([before, stream.destroyed]).toStrictEqual([false, true]);
    });
});
