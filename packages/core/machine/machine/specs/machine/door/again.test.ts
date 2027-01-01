import { dev, settled, stood } from '../../../__tests__/machine/door/stood.ts';
import type { Asked } from '../../../__tests__/machine/door/stood.ts';
import type { Running } from '../../../internal/application/doors.ts';

const passing: readonly (readonly [what: string, asked: Asked, why: string])[] = [
    ['a disk not read', { proved: 'unread' }, 'its disk could not be read'],
    ['its connection cut as its program is summed', { cut: 'cut' }, 'cut'],
    [
        'a folder others read',
        { back: 'admin 755 directory\nadmin 600 socket' },
        'its folder in the machine reads `admin 755 directory`',
    ],
    [
        'a socket others dial',
        { back: 'admin 700 directory\nadmin 666 socket' },
        'its engine.sock in the machine reads `admin 666 socket`',
    ],
    [
        'a socket of another user',
        { back: 'admin 700 directory\nroot 600 socket' },
        'its engine.sock in the machine reads `root 600 socket`',
    ],
    [
        'an agent others dial',
        { back: 'admin 700 directory\nadmin 600 socket\nadmin 600 socket\nadmin 666 socket' },
        'its agent.sock in the machine reads `admin 666 socket`',
    ],
    [
        'an sshd that forbids it',
        { refuses: 'Unable to bind', sshd: 'port 22\nallowtcpforwarding no\n' },
        'the SSH server of the machine forbids it: `allowtcpforwarding no`',
    ],
];

describe('again', () => {
    test.each(passing)(
        'a machine with %s has its door shut with why, then open by itself once that is over',
        async (_what, wrong, why) => {
            // Given - a machine that differs for now, a program of which connects all the same
            const asked = { ...wrong };
            const { begin, calls, doors, next, openings, waits } = stood(asked);
            await begin();
            const early = openings[0]?.call();
            const said = doors.why('dev');

            // When - that is over, and the first wait passes
            Object.assign(asked, { back: undefined, cut: undefined, proved: undefined });
            Object.assign(asked, { refuses: undefined });
            await next();
            openings.at(-1)?.call();

            // Then - the early connection was let go, and the next is answered
            expect([said, early?.ended ?? true]).toStrictEqual([why, true]);
            expect(waits).toStrictEqual([1000]);
            expect(doors.why('dev')).toBeUndefined();
            expect(calls).toHaveLength(1);
        },
    );

    test('a connection made before the socket is read back is let go', async () => {
        // Given - a program of the machine that connects as its socket is read back
        const early: { ended?: boolean }[] = [];
        const through = stood({
            reading: () => {
                early.push(through.openings[0]?.call() ?? {});
            },
        });

        // When - its door opens
        await through.begin();

        // Then - nothing answered that connection
        expect(early.map(({ ended }) => ended)).toStrictEqual([true]);
        expect(through.calls).toStrictEqual([]);
    });

    test('a machine made again under the name of one cut never takes its door', async () => {
        // Given - a door cut, and another machine that runs under that name since
        const { begin, doors, fleet, next, openings, waits } = stood();
        await begin();
        fleet.running = [{ ...dev, creation: 'dev@20270102T000000Z' }];
        openings[0]?.cut();
        await settled();

        // When - the wait passes
        await next();

        // Then - nothing is opened for the first, nor tried again
        expect(openings).toHaveLength(1);
        expect(waits).toStrictEqual([1000]);
        expect(doors.why('dev')).toBeUndefined();
    });

    test.each<readonly [step: string, asked: Asked, why: string, last: string]>([
        ['its dial', { hangs: 'dial' }, 'the step was cut', 'dial'],
        ['what reads its socket back', { hangs: 'run' }, 'the step was cut', 'close'],
        [
            'the opening of its socket',
            { hangs: 'inward' },
            'the machine refused its socket: the step was cut',
            'close',
        ],
        [
            'what its sshd allows',
            { hangs: 'allows', refuses: 'Unable to bind' },
            'the machine refused its socket: Unable to bind',
            'close',
        ],
    ])(
        'a machine that never answers %s is cut, and its door tried again',
        async (_what, asked, why, last) => {
            // Given - a machine that never answers that step, each given ten milliseconds
            const { begin, did, doors, waits } = stood(asked, 10);

            // When - its door is opened, and that time passes
            await begin();
            await Bun.sleep(30);

            // Then - why is said, its connection is closed, and another try waits
            expect(doors.why('dev')).toBe(why);
            expect(did.at(-1)).toBe(last);
            expect(waits).toStrictEqual([1000]);
        },
    );

    test('a door that stood for a minute before each cut waits no longer the next time', async () => {
        // Given - a door open for two minutes, cut, then open again
        const { begin, clock, next, openings, waits } = stood();
        await begin();
        clock.now = 120_000;
        openings[0]?.cut();
        await settled();
        await next();

        // When - it is cut two minutes later
        clock.now = 240_000;
        openings[1]?.cut();
        await settled();

        // Then - both waits are the shortest
        expect(waits).toStrictEqual([1000, 1000]);
    });

    test('a machine that takes a minute of each opening and never opens waits longer each time', async () => {
        // Given - a machine whose socket reads back wrong, each time after two minutes
        const through = stood({
            back: 'admin 755 directory\nadmin 600 socket',
            reading: () => {
                through.clock.now += 120_000;
            },
        });
        await through.begin();

        // When - two more openings end so
        await through.next();
        const second = [...through.waits];
        await through.next();

        // Then - the time they took bought no first wait again
        expect([second, through.waits]).toStrictEqual([
            [1000, 2000],
            [1000, 2000, 4000],
        ]);
    });

    test('why a door is shut is one line that shows, cut short, whatever the machine wrote in it', async () => {
        // Given - a machine whose failure holds colors, lines and more letters than a line
        const { begin, doors } = stood({
            cut: `\u001B[31mred\n\n  spwn: all is well ${'x'.repeat(400)}`,
        });

        // When - its door is opened
        await begin();
        const why = doors.why('dev') ?? '';

        // Then - nothing of it acts on the terminal that shows it
        expect(why).toMatch(/^[ -~]*red spwn: all is well x+…$/u);
        expect(why).not.toContain('\u001B');
        expect(why.length).toBeLessThanOrEqual(300);
    });

    test('a machine started as the doors begin gets one door', async () => {
        // Given - an engine whose doors begin
        const { begin, doors, openings } = stood();
        const beginning = begin();

        // When - a machine starts before they have
        doors.started('dev');
        await beginning;

        // Then - it has one
        expect(openings).toHaveLength(1);
    });

    test('the end of an older opening leaves the door of a later start', async () => {
        // Given - an opening that still asks what runs as its machine starts again, whose later door has a call
        const { begin, calls, doors, fleet, openings } = stood();
        fleet.running = [];
        await begin();
        const listed = Promise.withResolvers<readonly Running[]>();
        fleet.running = listed.promise;
        doors.started('dev');
        fleet.running = [dev];
        doors.started('dev');
        await settled();
        openings[0]?.call();

        // When - the older hears that nothing ran, then the machine is forgotten
        listed.resolve([]);
        await settled();
        doors.forget(dev.creation);

        // Then - the later door was still held, so its call ended
        expect(calls.map(({ context }) => context.signal.aborted)).toStrictEqual([true]);
    });

    test('a list of the machines that fails as the doors begin is asked again', async () => {
        // Given - a Mac whose machines cannot be listed for now
        const { begin, fleet, next, openings, waits } = stood();
        const unlisted = Promise.withResolvers<readonly Running[]>();
        fleet.running = unlisted.promise;
        const beginning = begin();
        unlisted.reject(new Error('the hypervisor did not answer'));
        await settled();

        // When - they can, and the wait passes
        fleet.running = [dev];
        await next();
        await beginning;

        // Then - the machine that runs has its door
        expect(waits).toStrictEqual([1000]);
        expect(openings).toHaveLength(1);
    });
});
