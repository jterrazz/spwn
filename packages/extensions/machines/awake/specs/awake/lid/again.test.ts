import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Context, Rooted } from '@spwn/core/extension';

import {
    answering,
    batt,
    clock,
    freeingLid,
    holdingLid,
    kept,
    refusedWith,
    term,
    watching,
} from '../../../__tests__/awake/awake.ts';
import type { Watched } from '../../../__tests__/awake/awake.ts';
import { awake } from '../../../extension.ts';
import { Awake, freeLid, holdLid, lid, lidOwed } from '../../../internal/application/awake.ts';

async function untilEnded(context: Context): Promise<void> {
    if (context.signal.aborted) {
        return;
    }
    await new Promise<void>((resolve) => {
        context.signal.addEventListener('abort', () => {
            resolve();
        });
    });
}

// value: a laptop on its adapter at 85 %, its clock at the moment of every ground, which answers what the attested
// models of `pmset` and `date` answer there (`packages/test/systems/attested/macos.yaml`), and holds by `caffeinate`
// until the hold's context ends, as the real program does; told to, it says when each hold started. It drives no
// emulated machine, since a hold that lasts waits on its context, which no emulated machine hands a proof.
function lasting(started: () => void = () => undefined): Watched {
    const held = newMachine('mac', awake())
        .answer(
            "Now drawing from 'AC Power'\n -InternalBattery-0 (id=4653155)\t85%; charged; 0:00 remaining present: true\n",
            0,
            ...batt.split(' '),
        )
        .answer('2026-11-30T14:02:00Z\n', 0, ...clock.split(' '))
        .answer('', 0, 'caffeinate', '-i', '-t', '14400')
        .answer('', 0, 'caffeinate', '-i', '-t', '3600')
        .admitting(0);
    return watching(held, async (context, command) => {
        const ran = await held.run(context, ...command);
        if (command[0] === 'caffeinate') {
            started();
            await untilEnded(context);
        }
        return ran;
    });
}

// value: when each hold started: `started` says one did, and `next` waits for the next.
function starts(): { readonly next: () => Promise<void>; readonly started: () => void } {
    let begun: (() => void) | undefined;
    const fresh = async (): Promise<void> => {
        await new Promise<void>((resolve) => {
            begun = resolve;
        });
    };
    let waiting = fresh();
    return {
        next: async () => {
            await waiting;
            waiting = fresh();
        },
        started: () => {
            begun?.();
        },
    };
}

// value: a machine whose port of root refuses the plan of that name once told to, and gives every other.
function refusing(base: Watched, refuses: () => boolean, plan: string): Watched {
    return {
        ...base,
        root: async (context: Context, name: string): Promise<Rooted> => {
            if (name === plan && refuses()) {
                throw new Error('the owner did not give the rights');
            }
            return await base.root(context, name);
        },
    };
}

// value: a laptop kept with its lid closed, whose port refuses to let it sleep, let go twice with no rights and once
// with them, by one of the two asks that let it go: what each refusal said, and what its record owed before and after.
async function refusedThenGiven(ask: 'leaves' | 'off'): Promise<{
    readonly owed: readonly (string | undefined)[];
    readonly refused: readonly string[];
}> {
    const hold = starts();
    let refuses = true;
    const mac = refusing(lasting(hold.started), () => refuses, freeLid);
    const a = new Awake();
    const asked = async (): Promise<string> => {
        try {
            await (ask === 'off' ? a.off(background(), mac, {}) : a.leaves(background(), mac));
            return 'let go';
        } catch (error) {
            return error instanceof Error ? (error.message.split(':')[0] ?? '') : String(error);
        }
    };
    const owes = async (): Promise<string | undefined> => {
        const record = await mac.history(background(), lid);
        return lidOwed(record.at(-1) ?? '');
    };
    await a.keep(background(), mac, term('4h', { lid: true }));
    await hold.next();
    const refused = [await asked(), await asked()];
    const before = await owes();
    refuses = false;
    refused.push(await asked());
    return { owed: [before, await owes()], refused };
}

describe('again', () => {
    test.each(['off', 'leaves'] as const)(
        'a lid the owner did not let sleep is said by %s, and the same ask lets it sleep once the rights are given',
        async (ask) => {
            // Given - a laptop kept with its lid closed, whose port refuses to let it sleep

            // When - it is let go twice with no rights, then once with them
            const { owed, refused } = await refusedThenGiven(ask);

            // Then - each refusal is said and the record kept, and the last ask freed the lid
            expect(refused).toStrictEqual([
                'awake.lid-still-held',
                'awake.lid-still-held',
                'let go',
            ]);
            expect(owed).toStrictEqual([
                'the Mac may still not sleep when its lid closes (`spwn-next awake off` lets it)',
                undefined,
            ]);
        },
    );

    test('testASecondLidHeldClosedLetsTheFirstGoBeforeItAsks: the first lid sleeps again before the second is asked', async () => {
        // Given - a laptop whose holds last until let go, and whose port of root gives its rights
        const hold = starts();
        const mac = lasting(hold.started);
        const a = new Awake();

        // When - it is kept with its lid closed for 4 hours, then for 1, then the engine ends
        await a.keep(background(), mac, term('4h', { lid: true }));
        await hold.next();
        await a.keep(background(), mac, term('1h', { lid: true }));
        await hold.next();
        await a.ends(background());
        const record = await mac.history(background(), lid);

        // Then - each lid was let sleep before the next was asked, and the record says it is free
        expect(mac.ran).toStrictEqual([
            batt,
            clock,
            ...holdingLid,
            'caffeinate -i -t 14400',
            batt,
            clock,
            ...freeingLid,
            ...holdingLid,
            'caffeinate -i -t 3600',
            ...freeingLid,
        ]);
        expect(record.at(-1)).toBe('{"held":false}');
    });

    test('testARefusedSecondLidSaysTheFirstWasLetGo: a second lid refused leaves nothing held, and says the first was let go', async () => {
        // Given - a laptop whose holds last until let go, whose port refuses the lid once told to, kept with its lid closed
        const hold = starts();
        let refuses = false;
        const mac = refusing(lasting(hold.started), () => refuses, holdLid);
        const a = new Awake();
        await a.keep(background(), mac, term('4h', { lid: true }));
        await hold.next();

        // When - the port refuses, and the lid is asked again
        refuses = true;
        const refused = await a
            .keep(background(), mac, term('1h', { lid: true }))
            .then(answering)
            .catch(refusedWith);
        const last = mac.ran.slice(-3);
        const shown = await a.show(background(), mac, {});
        const record = await mac.history(background(), lid);

        // Then - the refusal says the first was let go, its lid slept again, nothing holds, and the record says free
        expect(refused).toBe(
            'awake.lid-refused: mac: the keep-awake that held the lid was let go first: the owner did not give the rights',
        );
        expect([last, shown.kept, record.at(-1)]).toStrictEqual([
            freeingLid,
            null,
            '{"held":false}',
        ]);
    });

    test('testALidLeftHeldByAKilledEngineSleepsAgainAsTheNextOneOpens: the next engine lets the lid sleep once, and clears the record', async () => {
        // Given - an engine killed while its keep-awake held the lid, its hold never run
        const mac = lasting();
        const killed = new Awake();
        killed.start = async () => await Promise.resolve({ done: Promise.resolve() });
        await killed.keep(background(), mac, term('4h', { lid: true }));
        const before = await mac.history(background(), lid);
        mac.ran.splice(0);

        // When - the next engine opens, twice
        const again = kept();
        await again.opens(background(), mac);
        const first = [...mac.ran];
        mac.ran.splice(0);
        await again.opens(background(), mac);

        // Then - the record said held, the first opening let the lid sleep, and the second asked nothing
        expect([before, first, mac.ran]).toStrictEqual([['{"held":true}'], freeingLid, []]);
    });

    test('testAnEngineThatEndsWaitsForTheLidToSleepAgain: the engine that ends lets the lid sleep before it returns', async () => {
        // Given - a laptop whose holds last until let go, kept with its lid closed
        const mac = lasting();
        const a = new Awake();
        await a.keep(background(), mac, term('4h', { lid: true }));

        // When - the engine ends
        await a.ends(background());
        const record = await mac.history(background(), lid);

        // Then - the lid slept again and the rights were given back before it returned, and the record is cleared
        expect([mac.ran.slice(-2), record]).toStrictEqual([
            ['root: pmset -a disablesleep 0', 'ended'],
            ['{"held":false}'],
        ]);
    });
});
