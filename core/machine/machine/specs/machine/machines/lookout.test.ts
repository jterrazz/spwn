import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Lookout } from '../../../internal/infrastructure/own/lookout.ts';

// value: a lookout over files the proof writes, whose waits the proof ends itself: each wait asked, each look taken,
// and every time a watch was woken.
function looking(newer?: (seen: string, until: number) => boolean) {
    const waits: { readonly end: (passed: boolean) => void; readonly ms: number }[] = [];
    const saw = { files: 'dev stopped', looks: 0, unread: false, woken: 0 };
    const pause = async (context: Context, ms: number): Promise<boolean> =>
        await new Promise((resolve) => {
            waits.push({ end: resolve, ms });
            context.signal.addEventListener('abort', () => {
                resolve(false);
            });
        });
    const lookout = new Lookout(
        async () => {
            saw.looks += 1;
            return await (saw.unread
                ? Promise.reject(new Error('unread'))
                : Promise.resolve(saw.files));
        },
        () => {
            saw.woken += 1;
        },
        { ...(newer && { newer }), pause },
    );
    const pass = async (): Promise<void> => {
        waits.at(-1)?.end(true);
        await Bun.sleep(0);
    };
    return { lookout, pass, saw, waits };
}

// value: what is told of a change, written under the name of who hears it.
function hearing() {
    const heard: string[] = [];
    const hears = (who: string) => (): void => {
        heard.push(who);
    };
    return { heard, hears };
}

describe('lookout', () => {
    test('whoever follows, one loop looks every two seconds, and each hears a change once', async () => {
        // Given - two lists followed over the same files
        const { lookout, pass, saw, waits } = looking();
        const { heard, hears } = hearing();
        lookout.follow(hears('one'));
        lookout.follow(hears('two'));
        await Bun.sleep(0);

        // When - a look finds nothing new, the next finds a guest started, and one more finds it still so
        await pass();
        const steady = [...heard];
        saw.files = 'dev running';
        await pass();
        await pass();

        // Then - four looks in all, two seconds apart, one word to each and one to the watches
        expect(steady).toStrictEqual([]);
        expect(heard).toStrictEqual(['one', 'two']);
        expect([saw.looks, saw.woken, waits.map(({ ms }) => ms)]).toStrictEqual([
            4,
            1,
            [2000, 2000, 2000, 2000],
        ]);
    });

    test('nobody left: no look and no wait, until somebody follows again', async () => {
        // Given - two that follow, one of which leaves
        const { lookout, pass, saw, waits } = looking();
        const { heard, hears } = hearing();
        const [one, two] = [lookout.follow(hears('one')), lookout.follow(() => undefined)];
        await Bun.sleep(0);
        one();
        await pass();
        const kept = [saw.looks, waits.length];

        // When - the last one leaves, a guest changes, and somebody comes back
        two();
        saw.files = 'dev running';
        await pass();
        const ended = [saw.looks, waits.length, lookout.tells()];
        lookout.follow(hears('again'));
        await Bun.sleep(0);

        // Then - the looks ended with the last, and the one that comes back starts from the files as they are
        expect(kept).toStrictEqual([2, 2]);
        expect(ended).toStrictEqual([2, 2, false]);
        expect([saw.looks, waits.length, heard]).toStrictEqual([3, 3, []]);
    });

    test('one that comes with an older answer is told at once, and one whose answer holds is not', async () => {
        // Given - files that say since the second 50 that dev runs
        const asked: (readonly [string, number])[] = [];
        const { lookout, saw, waits } = looking((seen, until) => {
            asked.push([seen, until]);
            return until < 50;
        });
        const { heard, hears } = hearing();
        saw.files = 'dev running';

        // When - three come: one with an answer read before, one with an answer read after, one with none
        lookout.follow(hears('before'), 10);
        lookout.follow(hears('after'), 60);
        lookout.follow(hears('none'));
        await Bun.sleep(0);

        // Then - the first alone was told, from one look, with no wait in between
        expect(heard).toStrictEqual(['before']);
        expect(asked).toStrictEqual([
            ['dev running', 10],
            ['dev running', 60],
        ]);
        expect([saw.looks, waits.length, saw.woken]).toStrictEqual([1, 1, 0]);
    });

    test('files that cannot be read tell nothing, and the looks go on', async () => {
        // Given - somebody that follows, over files that cannot be read for a while
        const { lookout, pass, saw } = looking();
        lookout.follow(() => undefined);
        await Bun.sleep(0);
        const before = lookout.tells();
        saw.unread = true;
        await pass();
        const during = lookout.tells();

        // When - they are read again
        saw.unread = false;
        await pass();

        // Then - the lists were left to their own pace meanwhile alone
        expect([before, during, lookout.tells()]).toStrictEqual([true, false, true]);
    });
});
