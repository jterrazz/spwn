import { at, dev, settled, stood } from '../../../__tests__/machine/door/stood.ts';

const opening = [
    'proved',
    'keep',
    'dial',
    'sh',
    `socket ${at}`,
    `socket ${at.replace('engine', 'pipe')}`,
    `socket ${at.replace('engine', 'agent')}`,
    'stat',
];

describe('doors', () => {
    test('a running machine gets its door in order, and its caller is the creation this Mac read', async () => {
        // Given - one machine that runs
        const { begin, calls, did, doors, openings } = stood();

        // When - the engine begins to answer, and a program of the machine connects
        await begin();
        openings[0]?.call();

        // Then - its disk is proved and its program kept before anything is opened, and the folder is made anew first
        expect(did).toStrictEqual(opening);
        expect(calls.map((each) => each.caller)).toStrictEqual([
            { creation: dev.creation, id: 'dev' },
        ]);
        expect(doors.why('dev')).toBeUndefined();
    });

    test('each connection comes with the socket it was made on', async () => {
        // Given - a door open
        const { begin, calls, openings } = stood();
        await begin();

        // When - a program of the machine connects to each socket
        for (const way of ['pipe', 'engine', 'agent'] as const) {
            openings[0]?.call(way);
        }

        // Then - each is told from the others, of the same machine
        expect(calls.map((each) => each.way)).toStrictEqual(['pipe', 'engine', 'agent']);
        expect(new Set(calls.map((each) => each.caller.creation)).size).toBe(1);
    });

    test('a start before the engine answers opens nothing', async () => {
        // Given - an engine that answers at no door yet
        const { did, doors } = stood();

        // When - a machine starts
        doors.started('dev');
        await settled();

        // Then - nothing was asked of it
        expect(did).toStrictEqual([]);
    });

    test.each([
        ['another disk', { proved: false }, 'its disk is not proved to be the one Spwn made', 1],
        ['no right program', { lacking: 'its disk is full' }, 'its disk is full', 2],
        [
            'a folder others read',
            { back: 'admin 755 directory\nadmin 600 socket' },
            'its folder in the machine reads `admin 755 directory`',
            9,
        ],
        [
            'a socket others dial',
            { back: 'admin 700 directory\nadmin 666 socket' },
            'its engine.sock in the machine reads `admin 666 socket`',
            9,
        ],
        [
            'a socket of another user',
            { back: 'admin 700 directory\nroot 600 socket' },
            'its engine.sock in the machine reads `root 600 socket`',
            9,
        ],
        [
            'an agent others dial',
            { back: 'admin 700 directory\nadmin 600 socket\nadmin 600 socket\nadmin 666 socket' },
            'its agent.sock in the machine reads `admin 666 socket`',
            9,
        ],
        [
            'an sshd that forbids it',
            { refuses: 'Unable to bind', sshd: 'port 22\nallowtcpforwarding no\n' },
            'the SSH server of the machine forbids it: `allowtcpforwarding no`',
            7,
        ],
    ])('a machine with %s keeps its door shut, and says why', async (_what, asked, why, steps) => {
        // Given - a machine that differs
        const { begin, calls, did, doors, openings, waits } = stood(asked);

        // When - its door is opened, and a program of it connects all the same
        await begin();
        const connection = openings[0]?.call();

        // Then - nothing answers it, its connection is let go, and no other try is made
        expect(doors.why('dev')).toBe(why);
        expect(did).toHaveLength(steps);
        expect([calls, waits]).toStrictEqual([[], []]);
        expect(connection?.ended ?? true).toBe(true);
    });

    test('a machine whose record keeps no identity of its disk is said unproved, its disk never read nor tried again', async () => {
        // Given - a machine made before identities were kept
        const { begin, did, doors, fleet, waits } = stood();
        fleet.running = [{ ...dev, disk: '' }];

        // When - the engine begins to answer
        await begin();

        // Then - the cause is the record, and no other try is made
        expect(doors.why('dev')).toBe('Spwn cannot prove it made it');
        expect([did, waits]).toStrictEqual([[], []]);
    });

    test('a door cut is opened again, later each time, and never once its machine is off', async () => {
        // Given - a machine whose socket is refused with no cause
        const { begin, did, doors, fleet, next, waits } = stood({ refuses: 'Unable to bind' });
        await begin();

        // When - three more tries fail, then the machine is stopped
        await next();
        await next();
        await next();
        fleet.running = [];
        const before = did.length;
        await next();

        // Then - each wait is twice the one before, then nothing is asked and nothing is said
        expect(waits).toStrictEqual([1000, 2000, 4000, 8000]);
        expect(did).toHaveLength(before);
        expect(doors.why('dev')).toBeUndefined();
    });

    test('a cut ends the calls it carried, and the next door opens after the shortest wait', async () => {
        // Given - a door open for two minutes, with a call
        const { begin, calls, clock, next, openings, waits } = stood();
        await begin();
        openings[0]?.call();
        clock.now = 120_000;

        // When - its connection ends, and the wait passes
        openings[0]?.cut();
        await settled();
        const ended = calls[0]?.context.signal.aborted;
        await next();
        openings[1]?.call();

        // Then - the call ended, and another door answers
        expect(ended).toBe(true);
        expect(waits).toStrictEqual([1000]);
        expect(calls).toHaveLength(2);
        expect(calls[1]?.context.signal.aborted).toBe(false);
    });

    test('a machine deleted loses its door and its calls at once, and one made again keeps its own', async () => {
        // Given - a machine with a call, then another made under its name
        const { begin, calls, did, doors, fleet, openings } = stood();
        await begin();
        openings[0]?.call();
        const again = { ...dev, creation: 'dev@20270102T000000Z' };

        // When - the first is forgotten, the second starts, and the first is forgotten once more
        doors.forget(dev.creation);
        const ended = calls[0]?.context.signal.aborted;
        const late = openings[0]?.call();
        await settled();
        fleet.running = [again];
        doors.started('dev');
        await settled();
        doors.forget(dev.creation);
        openings[1]?.call();

        // Then - nothing of the first is answered, and the second calls as itself
        expect([ended, late?.ended]).toStrictEqual([true, true]);
        expect(did.filter((step) => step === 'close')).toHaveLength(1);
        expect(calls.map((each) => each.caller.creation)).toStrictEqual([
            dev.creation,
            again.creation,
        ]);
        expect(calls[1]?.context.signal.aborted).toBe(false);
    });

    test('a machine deleted while its door opens gets none', async () => {
        // Given - an engine that answers, and a machine that starts
        const { begin, calls, did, doors, openings } = stood();
        await begin();
        doors.started('dev');

        // When - it is forgotten before its door is open
        doors.forget(dev.creation);
        await settled();
        openings.at(-1)?.call();

        // Then - no call is answered
        expect(calls).toStrictEqual([]);
        expect(did.at(-1)).not.toBe('stat');
    });

    test('a machine started again changes its door for a new one', async () => {
        // Given - a door with a call
        const { begin, calls, doors, openings } = stood();
        await begin();
        openings[0]?.call();

        // When - its machine starts again
        doors.started('dev');
        await settled();
        openings[1]?.call();

        // Then - the first call ended, and the second is answered
        expect(calls.map((each) => each.context.signal.aborted)).toStrictEqual([true, false]);
    });

    test('an engine that ends shuts every door', async () => {
        // Given - a door with a call
        const { begin, calls, did, end, openings } = stood();
        await begin();
        openings[0]?.call();

        // When - the engine ends
        end();
        await settled();

        // Then - the call ended and the connection is closed
        expect(calls[0]?.context.signal.aborted).toBe(true);
        expect(did.at(-1)).toBe('close');
    });
});
