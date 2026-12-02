import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { macCalls } from '../../../composition.ts';
import type { Macs, Paired } from '../../../composition.ts';
import { told, unproved } from '../__setup__/outcomes.ts';
import type { Outcome } from '../__setup__/outcomes.ts';

// value: the paired Macs of the proofs as a link would report them: `mini`, whose address and hardware address it
// knows, `far`, which it knows nothing of, and `odd`, whose address ssh would read as an option; any other name is
// paired to no Mac. What each wake sent; what the Mac's engine answers at each look, in order, then nothing more to
// look at; how many times it was asked and looked again; and each notice told.
class Pairing {
    asked = 0;
    looked = 0;
    readonly sent: Uint8Array[] = [];
    readonly told: string[] = [];
    readonly #answers: readonly boolean[];
    readonly #fails: Error | undefined;
    readonly #sendTo: Error | undefined;

    constructor(given: {
        readonly answers?: readonly boolean[];
        readonly fails?: Error;
        readonly sendTo?: Error;
    } = {}) {
        this.#answers = given.answers ?? [];
        this.#fails = given.fails;
        this.#sendTo = given.sendTo;
    }

    macs(): Macs {
        const known = new Map<string, Paired>([
            ['mini', { address: '192.168.1.20', hardware: 'a4:83:e7:01:02:03' }],
            ['far', { address: '', hardware: '' }],
            ['odd', { address: '-oProxyCommand=touch /tmp/pwned', hardware: 'a4:83:e7' }],
        ]);
        return {
            answers: async () => {
                this.asked += 1;
                return await Promise.resolve(this.#answers[this.asked - 1] === true);
            },
            known: '/state/ssh',
            look: async () => {
                this.looked += 1;
                return await Promise.resolve(this.looked < this.#answers.length);
            },
            mac: async (_context, name) => {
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

function row(
    call: string,
    outcome: string,
    calls: Outcome['calls'],
    args: string,
    exit: Outcome['exit'],
    answered: string,
    refused: string,
): Outcome {
    return { answered, args: args.split(' '), call, calls, exit, outcome, refused };
}

// value: a watch of a told wake let run to its end: its looks are promises the runner settles once nothing waits.
async function settled(macs: Macs, args: readonly string[]): Promise<readonly [number, string]> {
    let ended: () => void = () => {};
    const done = new Promise<void>((resolve) => {
        ended = resolve;
    });
    const watched: Macs = {
        ...macs,
        look: async (context) => {
            const again = await macs.look(context);
            if (!again) {
                ended();
            }
            return again;
        },
        tell: (title, body) => {
            macs.tell(title, body);
            ended();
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
    test('testEveryDeclaredOutcomeOfUnlockAndWake', async () => {
        // Given - the paired Macs, a book that cannot be read, and a network that refuses the packet
        const p = new Pairing();
        const calls = macCalls(p.macs());
        const failing = macCalls(new Pairing({ fails: new Error('the book is unreadable') }).macs());
        const refusing = macCalls(
            new Pairing({ sendTo: new Error('no route to the local network') }).macs(),
        );
        const outcomes = [
            row('machines.unlock', 'done', calls, 'machines unlock mini', 0, '{"mac":"mini","address":"192.168.1.20","known":"/state/ssh/mini.preboot"}\n', ''),
            row('machines.unlock', 'machine.no-mac', calls, 'machines unlock ghost', 2, '', 'machine.no-mac: ghost'),
            row('machines.unlock', 'machine.unaddressed', calls, 'machines unlock far', 2, '', 'machine.unaddressed: far'),
            row('machines.unlock', 'machine.unaddressed, an option', calls, 'machines unlock odd', 2, '', 'machine.unaddressed: odd'),
            row('machines.unlock', 'machine.host-failed', failing, 'machines unlock mini', 1, '', 'machine.host-failed: mini: the book is unreadable'),
            row('machines.wake', 'done', calls, 'machines wake mini', 0, '{"mac":"mini","sent":true,"told":false}\n', ''),
            row('machines.wake', 'machine.bad-wake', calls, 'machines wake mini --no-packet', 2, '', 'machine.bad-wake: mini'),
            row('machines.wake', 'machine.no-mac', calls, 'machines wake ghost', 2, '', 'machine.no-mac: ghost'),
            row('machines.wake', 'machine.unaddressed', calls, 'machines wake far', 2, '', 'machine.unaddressed: far'),
            row('machines.wake', 'machine.unaddressed, half an address', calls, 'machines wake odd', 2, '', 'machine.unaddressed: odd'),
            row('machines.wake', 'machine.host-failed', refusing, 'machines wake mini', 1, '', 'machine.host-failed: mini: no route to the local network'),
        ];

        // When - every outcome is asked through the command derived from its declaration
        const [got, want] = await told(outcomes);

        // Then - the streams are exact, every mode is proved, and the one wake sent the one packet of mini's address
        const mini = [0xa4, 0x83, 0xe7, 0x01, 0x02, 0x03];
        expect(got).toStrictEqual(want);
        expect(unproved(outcomes, calls)).toStrictEqual([]);
        expect(p.sent.map((one) => [...one])).toStrictEqual([
            [...Array.from({ length: 6 }, () => 0xff), ...Array.from({ length: 16 }, () => mini).flat()],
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
});
