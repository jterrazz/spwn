import { besideOf } from '@spwn/core/kernel/call/beside';
import { steppingOf, steppingOn } from '@spwn/core/kernel/call/stepping';
import { background } from '@spwn/core/kernel/confirmation/context';

import { One } from '../guarded.ts';
import { exclusive, sources, turn } from '../keys.ts';
import type { Key } from '../keys.ts';
import { lending, stepping } from '../lent.ts';
import { lentOf } from '../loan.ts';

const keys = [exclusive(turn), exclusive('guest:a')];
const lent = [exclusive(turn)];

const nothing = async (): Promise<void> => {
    await Promise.resolve();
};
const named = (moved: readonly Key[]): string => moved.map((key) => key.name).join(' ');

// value: a hold of the turn that says what it gives back and takes again, each time as soon as `again` lets it.
function held(again: Promise<unknown> = Promise.resolve()) {
    const said: string[] = [];
    const taken = lentOf(
        keys,
        (away) => {
            said.push(`free ${named(away)}`);
        },
        async (away, bounded) => {
            await again;
            said.push(`${bounded ? 'bounded ' : ''}take ${named(away)}`);
        },
    );
    return { ...taken, said };
}

// value: a part of an act that says its name when it begins, ends when let go, and says when the act goes on from it.
function part(said: string[], name: string) {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    return {
        end: () => {
            resolve(undefined);
        },
        run: async () => {
            said.push(name);
            await promise;
        },
    };
}

describe('loan', () => {
    // invariant: parts side by side are one loan, and none goes on before the turn is back.
    test('two parts side by side lend the turn once, and the first ended waits for the turn to be back', async () => {
        // Given - two parts of one act, begun one after the other
        const { lend, said } = held();
        const step = stepping(lend);
        const [first, second] = [part(said, 'first'), part(said, 'second')];
        const both = [first, second].map(async (one, at) => {
            await step(one.run);
            said.push(`after ${at === 0 ? 'first' : 'second'}`);
        });

        // When - the first ends, then the second
        await Bun.sleep(1);
        first.end();
        await Bun.sleep(1);
        second.end();
        await Promise.all(both);

        // Then - the turn was given and taken once around both
        expect(said).toStrictEqual([
            'free turn',
            'first',
            'second',
            'take turn',
            'after first',
            'after second',
        ]);
    });

    test('a part inside a part is of its loan, and a part that failed takes the turn back as one that ended', async () => {
        // Given - an act that lends its turn
        const { lend, said } = held();
        const act = steppingOn(background(), stepping(lend));

        // When - a part runs one inside it, which fails
        const failed = await steppingOf(act)(async (inside) => {
            await steppingOf(inside)(
                async () => await Promise.reject(new Error('the guest is gone')),
            );
        }).catch(String);

        // Then - one loan, taken back before the failure was told
        expect([failed, said]).toStrictEqual([
            'Error: the guest is gone',
            ['free turn', 'take turn'],
        ]);
    });

    test('a part begun while the turn is being taken back waits for it, then lends it again', async () => {
        // Given - an act whose turn is slow to come back after a first part
        const back = Promise.withResolvers<undefined>();
        const { lend, said } = held(back.promise);
        const step = stepping(lend);
        const first = step(async () => await Promise.resolve(said.push('first')));
        await Bun.sleep(1);

        // When - a second part is begun before the turn is back
        const second = step(async () => await Promise.resolve(said.push('second')));
        await Bun.sleep(1);
        const before = [...said];
        back.resolve(undefined);
        await Promise.all([first, second]);

        // Then - it ran in a loan of its own
        expect(before).toStrictEqual(['free turn', 'first']);
        expect(said).toStrictEqual([
            'free turn',
            'first',
            'take turn',
            'free turn',
            'second',
            'take turn',
        ]);
    });

    test('an act that ended takes nothing again for a part it left running, and lends nothing more', async () => {
        // Given - a part left running by an act that ended
        const { lend, release, said } = held();
        const left = part(said, 'left');
        const running = lend(lent, left.run);
        release();

        // When - that part ends, and another begins
        left.end();
        await running;
        await lend(lent, async () => await Promise.resolve(said.push('late')));

        // Then - each key was given back once, and none taken
        expect(said).toStrictEqual(['free turn', 'left', 'free guest:a', 'late']);
    });

    test('a turn that comes back after the act ended is given back at once', async () => {
        // Given - an act that ends while its turn is on its way back
        const back = Promise.withResolvers<undefined>();
        const { lend, release, said } = held(back.promise);
        const running = lend(lent, nothing);
        await Bun.sleep(1);
        release();

        // When - the turn is back
        back.resolve(undefined);
        await running;

        // Then - it is held by nobody
        expect(said).toStrictEqual(['free turn', 'free guest:a', 'take turn', 'free turn']);
    });

    test('an act that wrote nothing yet takes its keys back within its wait', async () => {
        // Given - an act that lends its turn as bounded
        const { lend, said } = held();

        // When - its part ends
        await lend(lent, nothing, true);

        // Then - the turn was asked within the wait of the act
        expect(said).toStrictEqual(['free turn', 'bounded take turn']);
    });

    test.each(['sources.add', 'sources.update'])(
        '%s takes the turn back within its wait once git answered, since it wrote nothing yet',
        async (name) => {
            // Given - an act on the shared sources
            const { lend, said } = held();
            const act = lending(background(), lend, {
                input: {},
                keys: [exclusive(turn), exclusive(sources)],
                name,
            });

            // When - git reaches the network
            await besideOf(act)(async () => await Promise.resolve(said.push('git')));

            // Then - the turn was lent meanwhile, and asked again as an act that may still be refused
            expect(said).toStrictEqual(['free turn', 'git', 'bounded take turn']);
        },
    );

    // invariant: an act in the middle of what it writes takes its turn back before the acts that wait to begin.
    test('an act takes the turn it lent back before an act that waited for it all along', async () => {
        // Given - an act that lent its turn, a second that holds it meanwhile, and a third that waits behind that one
        const one = new One();
        const ran: string[] = [];
        const over = Promise.withResolvers<undefined>();
        const second = Promise.withResolvers<undefined>();
        const lender = one.under(lent, async (lend) => {
            await lend(lent, async () => {
                await over.promise;
            });
            ran.push('lender');
        });
        await Bun.sleep(1);
        const holder = one.under(lent, async () => {
            await second.promise;
            ran.push('second');
        });
        await Bun.sleep(1);
        const waiter = one.under(lent, async () => {
            ran.push('third');
            await Promise.resolve();
        });

        // When - the part lent for ends while the second still holds the turn, then the second ends
        over.resolve(undefined);
        await Bun.sleep(1);
        second.resolve(undefined);
        await Promise.all([lender, holder, waiter]);

        // Then - the lender went on before the third began
        expect(ran).toStrictEqual(['second', 'lender', 'third']);
    });

    test('a beat that never waits for its keys takes the turn it lent back first too', async () => {
        // Given - a beat that lent its turn, a second act that holds it meanwhile, and a third behind that one
        const one = new One();
        const ran: string[] = [];
        const over = Promise.withResolvers<undefined>();
        const second = Promise.withResolvers<undefined>();
        const beat = one.tried(lent, 'beat');
        const beating = async (): Promise<void> => {
            await beat?.lend(lent, async () => {
                await over.promise;
            });
            ran.push('beat');
            beat?.release();
        };
        const lender = beating();
        const holder = one.under(lent, async () => {
            await second.promise;
            ran.push('second');
        });
        await Bun.sleep(1);
        const waiter = one.under(lent, async () => {
            ran.push('third');
            await Promise.resolve();
        });

        // When - the part lent for ends while the second still holds the turn, then the second ends
        over.resolve(undefined);
        await Bun.sleep(1);
        second.resolve(undefined);
        await Promise.all([lender, holder, waiter]);

        // Then - the beat went on before the third began
        expect(ran).toStrictEqual(['second', 'beat', 'third']);
    });
});
