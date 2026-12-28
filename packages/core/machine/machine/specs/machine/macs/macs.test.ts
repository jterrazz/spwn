import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { outcomesOf, told, unproved } from '../../../__tests__/machine/outcomes.ts';
import { macCalls, pairedMacs } from '../../../composition.ts';
import type { Macs, Paired } from '../../../composition.ts';

// value: a name no device can take, which climbs out of the folder of the pre-boot known hosts to a file of keys.
const climbing = '../../../Users/x/.ssh/authorized_keys';

// value: the paired Macs of the proofs as a link would report them: `mini`, whose address and hardware address it
// knows, `far`, which it knows nothing of, `odd`, whose address ssh would read as an option, and one a book that let
// it in would hold under `climbing`; any other name is paired to no Mac. The names the book was asked; what each wake
// sent; what the Mac's engine answers at each look, in order, then nothing more to
// look at; how many times it was asked and looked again; and each notice told.
class Pairing {
    asked = 0;
    looked = 0;
    readonly named: string[] = [];
    readonly sent: Uint8Array[] = [];
    readonly told: string[] = [];
    readonly watches: Promise<void>[] = [];
    readonly #answers: readonly boolean[];
    readonly #fails: Error | undefined;
    readonly #sendTo: Error | undefined;

    constructor(
        given: {
            readonly answers?: readonly boolean[];
            readonly fails?: Error;
            readonly sendTo?: Error;
        } = {},
    ) {
        this.#answers = given.answers ?? [];
        this.#fails = given.fails;
        this.#sendTo = given.sendTo;
    }

    macs(): Macs {
        const known = new Map<string, Paired>([
            ['mini', { address: '192.168.1.20', hardware: 'a4:83:e7:01:02:03' }],
            ['far', { address: '', hardware: '' }],
            ['odd', { address: '-oProxyCommand=touch /tmp/pwned', hardware: 'a4:83:e7' }],
            [climbing, { address: '192.168.1.30', hardware: 'a4:83:e7:01:02:04' }],
        ]);
        return {
            answers: async () => {
                this.asked += 1;
                return await Promise.resolve(this.#answers[this.asked - 1] === true);
            },
            held: (watch) => {
                this.watches.push(watch);
            },
            known: '/state/ssh',
            look: async () => {
                this.looked += 1;
                return await Promise.resolve(this.looked < this.#answers.length);
            },
            mac: async (_context, name) => {
                this.named.push(name);
                if (this.#fails !== undefined) {
                    throw this.#fails;
                }
                return await Promise.resolve(known.get(name));
            },
            send: async (_context, packet) => {
                this.sent.push(packet);
                if (this.#sendTo !== undefined) {
                    throw this.#sendTo;
                }
                await Promise.resolve();
            },
            tell: (title, body) => {
                this.told.push(`${title}: ${body}`);
            },
            within: 3_600_000,
        };
    }
}

// value: every outcome, in the order it is asked: `call | outcome | calls | words | exit | answered | refused`.
const lines = [
    'machines.unlock | done | calls | machines unlock mini | 0 | {"mac":"mini","address":"192.168.1.20","known":"/state/ssh/mini.preboot"} | ',
    'machines.unlock | machine.no-mac | calls | machines unlock ghost | 2 |  | machine.no-mac: ghost',
    'machines.unlock | machine.no-mac, a name no device takes | calls | machines unlock ../../../Users/x/.ssh/authorized_keys | 2 |  | machine.no-mac: ../../../Users/x/.ssh/authorized_keys',
    'machines.wake | machine.no-mac, a name no device takes | calls | machines wake ../../../Users/x/.ssh/authorized_keys | 2 |  | machine.no-mac: ../../../Users/x/.ssh/authorized_keys',
    'machines.unlock | machine.unaddressed | calls | machines unlock far | 2 |  | machine.unaddressed: far',
    'machines.unlock | machine.unaddressed, an option | calls | machines unlock odd | 2 |  | machine.unaddressed: odd',
    'machines.unlock | machine.host-failed | failing | machines unlock mini | 1 |  | machine.host-failed: mini: the book is unreadable',
    'machines.wake | done | calls | machines wake mini | 0 | {"mac":"mini","sent":true,"told":false} | ',
    'machines.wake | machine.bad-wake | calls | machines wake mini --no-packet | 2 |  | machine.bad-wake: mini',
    'machines.wake | machine.no-mac | calls | machines wake ghost | 2 |  | machine.no-mac: ghost',
    'machines.wake | machine.unaddressed | calls | machines wake far | 2 |  | machine.unaddressed: far',
    'machines.wake | machine.unaddressed, half an address | calls | machines wake odd | 2 |  | machine.unaddressed: odd',
    'machines.wake | machine.host-failed | refusing | machines wake mini | 1 |  | machine.host-failed: mini: no route to the local network',
];

// value: a watch of a told wake let run to its end: its looks are promises the runner settles once nothing waits.
async function settled(macs: Macs, args: readonly string[]): Promise<readonly [number, string]> {
    const { promise: done, resolve: ended } = Promise.withResolvers<undefined>();
    const watched: Macs = {
        ...macs,
        look: async (context) => {
            const again = await macs.look(context);
            if (!again) {
                ended(undefined);
            }
            return again;
        },
        tell: (title, body) => {
            macs.tell(title, body);
            ended(undefined);
        },
    };
    const [exit, answered] = await new Program({ calls: macCalls(watched), name: 'spwn' }).told(
        background(),
        args,
    );
    await done;
    return [exit, answered];
}

describe('macs', () => {
    test('a real pairing without a return signal refuses a notification-only wake', async () => {
        // Given - the pairing book recognizes the Mac but has no wake or preboot provider
        const notices: string[] = [];
        const macs = pairedMacs({
            paired: async () => await Promise.resolve(true),
            state: '/state',
            tell: (title) => {
                notices.push(title);
            },
        });
        const program = new Program({ calls: macCalls(macs), name: 'spwn' });

        // When - the pairing cannot detect a return
        const result = await program.told(background(), [
            'machines',
            'wake',
            'mini',
            '--tell',
            '--no-packet',
        ]);

        // Then - no watch or packet is promised
        expect([result, notices]).toStrictEqual([
            [2, '', 'machine.unaddressed: mini: this pairing cannot detect a return or notify you'],
            [],
        ]);
    });

    test('wake, preboot handoff and return stay distinct on a simulated Mac', async () => {
        // Given - the sleeping Mac can wake, its preboot service answers before its engine
        const pair = new Pairing();
        const state: { phase: 'awake' | 'preboot' | 'sleeping' } = { phase: 'sleeping' };
        const driver = pair.macs();
        const simulated: Macs = {
            ...driver,
            mac: async () =>
                await Promise.resolve({
                    hardware: 'a4:83:e7:01:02:03',
                    address: '192.168.1.20',
                    state: state.phase,
                }),
            send: async (context, packet) => {
                await driver.send?.(context, packet);
                state.phase = 'preboot';
            },
            answers: async () => await Promise.resolve(state.phase === 'awake'),
            look: async () => {
                state.phase = 'awake';
                return await Promise.resolve(true);
            },
        };
        const program = new Program({ calls: macCalls(simulated), name: 'spwn' });
        const unlock = async () => await program.told(background(), ['machines', 'unlock', 'mini']);

        // When - the Mac wakes to preboot, the owner takes the separate login route and the engine answers later
        const sleeping = await unlock();
        const waking = await program.told(background(), ['machines', 'wake', 'mini']);
        const handoff = await unlock();
        const waiting = await program.told(background(), [
            'machines',
            'wake',
            'mini',
            '--tell',
            '--no-packet',
        ]);
        await Promise.all(pair.watches);
        const awake = await unlock();

        // Then - only preboot can offer its separate first-use route and only engine return triggers a notice
        expect([
            sleeping[0],
            waking[0],
            handoff[1],
            waiting[0],
            awake[0],
            pair.sent.length,
            pair.told,
        ]).toStrictEqual([
            2,
            0,
            '{"mac":"mini","address":"192.168.1.20","known":"/state/ssh/mini.preboot"}\n',
            0,
            2,
            1,
            ['A Mac answers again: mini answers again'],
        ]);
    });

    test('testEveryDeclaredOutcomeOfUnlockAndWake', async () => {
        // Given - the paired Macs, a book that cannot be read, and a network that refuses the packet
        const p = new Pairing();
        const calls = macCalls(p.macs());
        const failing = macCalls(
            new Pairing({ fails: new Error('the book is unreadable') }).macs(),
        );
        const refusing = macCalls(
            new Pairing({ sendTo: new Error('no route to the local network') }).macs(),
        );
        const outcomes = outcomesOf({ calls, failing, refusing }, lines);

        // When - every outcome is asked through the command derived from its declaration
        const [got, want] = await told(outcomes);

        // Then - the streams are exact, every mode is proved, and the one wake sent the one packet of mini's address
        const mini = [0xa4, 0x83, 0xe7, 0x01, 0x02, 0x03];
        expect(got).toStrictEqual(want);
        expect(unproved(outcomes, calls)).toStrictEqual([]);
        expect(p.sent.map((one) => [...one])).toStrictEqual([
            [
                ...Array.from({ length: 6 }, () => 0xff),
                ...Array.from({ length: 16 }, () => mini).flat(),
            ],
        ]);
    });

    test('testAToldWakeTellsOnceTheMacAnswersAgain', async () => {
        // Given - a Mac whose engine answers at the third look
        const p = new Pairing({ answers: [false, false, true] });

        // When - it is woken with --tell and --no-packet, and its watch runs to its end
        const [exit, answered] = await settled(p.macs(), [
            'machines',
            'wake',
            'mini',
            '--tell',
            '--no-packet',
        ]);

        // Then - one notice at the third answer, after two looks, and nothing sent
        expect([exit, answered, p.told, p.asked, p.looked, p.sent.length]).toStrictEqual([
            0,
            '{"mac":"mini","sent":false,"told":true}\n',
            ['A Mac answers again: mini answers again'],
            3,
            2,
            0,
        ]);
    });

    test('testAToldWakeOfAMacThatNeverAnswersTellsNothing', async () => {
        // Given - a Mac whose engine never answers in two looks
        const p = new Pairing({ answers: [false, false] });

        // When - it is woken with --tell, and its watch runs to its end
        const [exit] = await settled(p.macs(), ['machines', 'wake', 'mini', '--tell']);

        // Then - no notice after two answers, and the packet sent
        expect([exit, p.told.length, p.asked, p.looked, p.sent.length]).toStrictEqual([
            0, 0, 2, 2, 1,
        ]);
    });

    test('a name no device takes is refused before the book is asked, so no path is made of it', async () => {
        // Given - a book that would answer a Mac under a name that climbs to a file of keys
        const p = new Pairing();
        const program = new Program({ calls: macCalls(p.macs()), name: 'spwn' });

        // When - that Mac is unlocked, then woken
        const unlocked = await program.told(background(), ['machines', 'unlock', climbing]);
        const woken = await program.told(background(), ['machines', 'wake', climbing]);

        // Then - each is no Mac, and the book was never asked the name
        expect([unlocked, woken, p.named]).toStrictEqual([
            [2, '', `machine.no-mac: ${climbing}`],
            [2, '', `machine.no-mac: ${climbing}`],
            [],
        ]);
    });

    test('a told wake looks no more once its time is past, though its Mac never answers', async () => {
        // Given - a Mac whose engine never answers, and looks that wait a little and go on while the watch's time lasts
        const p = new Pairing();
        let looks = 0;
        const macs: Macs = {
            ...p.macs(),
            answers: async () => await Promise.resolve(false),
            look: async (context) => {
                looks += 1;
                await Bun.sleep(5);
                return !context.signal.aborted && looks < 200;
            },
            within: 50,
        };
        const program = new Program({ calls: macCalls(macs), name: 'spwn' });

        // When - it is woken with --tell, and its watch runs to its end
        await program.told(background(), ['machines', 'wake', 'mini', '--tell', '--no-packet']);
        await Promise.all(p.watches);

        // Then - the watch ended by its time, long before the looks' own bound, and told nothing
        expect([looks < 200, p.told]).toStrictEqual([true, []]);
    });

    test('a told wake whose Mac cannot be asked ends, and its watch never fails', async () => {
        // Given - a Mac whose answer cannot be read, and one whose next look cannot be waited for
        const p = new Pairing();
        const down = new Error('the link is down');
        const unanswered: Macs = { ...p.macs(), answers: async () => await Promise.reject(down) };
        const unlooked: Macs = { ...p.macs(), look: async () => await Promise.reject(down) };
        const args = ['machines', 'wake', 'mini', '--tell', '--no-packet'];

        // When - each is woken with --tell, and both watches settle
        await new Program({ calls: macCalls(unanswered), name: 'spwn' }).told(background(), args);
        await new Program({ calls: macCalls(unlooked), name: 'spwn' }).told(background(), args);
        const watches = await Promise.allSettled(p.watches);

        // Then - both watches ended without failing, and told nothing
        expect([watches.map((one) => one.status), p.told]).toStrictEqual([
            ['fulfilled', 'fulfilled'],
            [],
        ]);
    });
});
