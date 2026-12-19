import { background } from '../../../../../kernel/confirmation/context.ts';
import { Beats } from '../../../internal/application/beats.ts';

async function settledTurns(): Promise<void> {
    for (let turn = 0; turn < 20; turn += 1) {
        await Promise.resolve();
    }
}

describe('listing', () => {
    test('a list of the machines that answers after its cut changes nothing: the names a later list gave are kept', async () => {
        // Given - a fleet whose first list answers only once let go, after its cut, and every later one at once
        const late = Promise.withResolvers<readonly string[]>();
        let lists = 0;
        const asked: string[] = [];
        const beats = new Beats({
            jobs: [],
            lane: { busy: () => false },
            names: async () => {
                lists += 1;
                return lists === 1 ? await late.promise : await Promise.resolve(['dev']);
            },
            stopped: async (_context, machine) => {
                asked.push(machine);
                return await Promise.resolve(false);
            },
        });

        // When - the first list is cut at 10 s, a second answers at 20 s, the first answers late, dev watched after
        const first = beats.tick(background(), 0);
        await settledTurns();
        await beats.tick(background(), 10_000);
        await first;
        beats.seen('machine/dev/activity', '');
        await beats.tick(background(), 20_000);
        await settledTurns();
        late.resolve(['ghost']);
        await settledTurns();
        for (const at of [22_000, 24_000]) {
            beats.seen('machine/dev/activity', '');
            await beats.tick(background(), at);
            await settledTurns();
        }

        // Then - dev, as the second list said, is beaten at 24 s
        expect(asked).toStrictEqual(['dev']);
    });

    test('a list cut while a newer one is asked never lets a third run beside the newer one', async () => {
        // Given - a fleet whose lists never answer, each counted
        let lists = 0;
        const beats = new Beats({
            jobs: [],
            lane: { busy: () => false },
            names: async () => {
                lists += 1;
                return await Promise.withResolvers<readonly string[]>().promise;
            },
            stopped: async () => await Promise.resolve(false),
        });

        // When - the first list is cut at 10 s by a tick that asks a newer one for a page read meanwhile, then 1 s passes
        const first = beats.tick(background(), 0);
        await settledTurns();
        beats.seen('machine/dev/activity', '');
        await beats.tick(background(), 10_000);
        await first;
        await settledTurns();
        await beats.tick(background(), 11_000);
        await settledTurns();

        // Then - two lists were asked, never a third beside the second
        expect(lists).toBe(2);
    });
});
