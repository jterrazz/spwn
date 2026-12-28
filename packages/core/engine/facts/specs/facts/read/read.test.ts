import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { settled } from '../../../__tests__/facts/clock.ts';
import { cups, Desk, failing, slow } from '../../../__tests__/facts/desk.ts';

describe('read', () => {
    test('reads nothing while nobody looks', async () => {
        // Given - a fact asked once, then left alone through an act and ten minutes
        const desk = new Desk();
        await desk.ask();
        desk.act(() => {
            desk.truth = 'two';
        });
        await desk.clock.pass(600_000);

        // Then - it was read that once, and no timer waits
        expect(desk.reads).toBe(1);
        expect(desk.clock.waiting()).toBe(0);
    });

    test('answers ten readers from one read', async () => {
        // Given - a read that takes its time, asked by ten and looked at by an eleventh
        const desk = new Desk();
        desk.held = true;
        const asked = Array.from({ length: 10 }, async () => await desk.ask());
        const watched = desk.watch();
        await settled();
        await desk.release();

        // Then - one read answered them all
        const said = await Promise.all(asked);
        expect(said).toStrictEqual(Array.from({ length: 10 }, () => 'one'));
        expect(watched.told).toHaveLength(1);
        expect(desk.reads).toBe(1);
        watched.leave();
        await watched.ended;
    });

    test('hands a call no answer older than two seconds, whatever may be shown', async () => {
        // Given - an answer kept, and a truth that changed with no act of Spwn
        const desk = new Desk();
        await desk.ask();
        desk.truth = 'two';

        // Then - a call just after has the kept one, and a call later reads
        await desk.clock.pass(2000);
        const said = await desk.ask();
        expect(said).toBe('one');
        await desk.clock.pass(1);
        const next = await desk.ask();
        expect(next).toBe('two');
        expect(desk.reads).toBe(2);
    });

    test('takes an answer dated later than now for too old', async () => {
        // Given - an answer kept, then a clock set back an hour
        const desk = new Desk();
        await desk.ask();
        desk.clock.at -= 3_600_000;
        desk.truth = 'two';

        // Then - it is read again
        const said = await desk.ask();
        expect(said).toBe('two');
    });

    test('reads again for a call that joined a read begun too long ago', async () => {
        // Given - a read under way for five seconds, and a truth that changed since it looked
        const desk = new Desk();
        desk.held = true;
        const first = desk.ask();
        await desk.clock.pass(5000);
        desk.truth = 'two';
        const second = desk.ask();
        await desk.release();
        await desk.release();

        // Then - who asked first has what it saw, and who asked later the truth of its own time
        const said = await first;
        expect(said).toBe('one');
        const next = await second;
        expect(next).toBe('two');
    });

    test('answers everyone who asked by then with one failure, and reads for who asks after', async () => {
        // Given - a read that fails after ten seconds, asked, looked at, and asked again a second after it began
        const desk = new Desk({ fresh: { after: [], most: 60 } });
        desk.failure = slow.of('cups');
        desk.held = true;
        const first = failing(desk.ask());
        const watched = desk.watch();
        await desk.clock.pass(1000);
        const second = failing(desk.ask());
        await desk.clock.pass(9000);
        await desk.release();
        const said = [await first, await second];
        const { reads } = desk;

        // When - one of them asks again a second after they were told
        await desk.clock.pass(1000);
        desk.failure = undefined;
        desk.held = false;
        const next = await desk.ask();

        // Then - it was read once for them both, and once more for who asked after
        expect(said.every((one) => one.includes('desk.slow'))).toBe(true);
        expect([reads, next, desk.reads]).toStrictEqual([1, 'one', 2]);
        watched.leave();
        await watched.ended;
    });

    test('never tells who asked while it ran how a read begun long before failed', async () => {
        // Given - a read under way for five seconds, asked again, that then fails as its cause ends
        const desk = new Desk();
        desk.failure = slow.of('cups');
        desk.held = true;
        const first = failing(desk.ask());
        await desk.clock.pass(5000);
        const second = desk.ask();
        await settled();
        await desk.release();
        desk.failure = undefined;
        await desk.release();

        // Then - who asked first hears the failure, and who asked later what is true since
        await expect(first).resolves.toContain('desk.slow');
        await expect(second).resolves.toBe('one');
        expect(desk.reads).toBe(2);
    });

    test('tells who asked while it ran why it failed when the next read has not ended in time', async () => {
        // Given - a read that fails five seconds after a second question, and a next one that never ends
        const desk = new Desk();
        desk.failure = slow.of('cups');
        desk.held = true;
        const first = failing(desk.ask());
        await desk.clock.pass(5000);
        let said = '';
        const hears = async (): Promise<void> => {
            said = await failing(desk.ask());
        };
        const second = hears();
        await desk.clock.pass(5000);
        await desk.release();
        await first;

        // When - twenty-nine seconds passed since that question
        await desk.clock.pass(23_900);
        const early = said;
        await desk.clock.pass(100);
        await second;

        // Then - it was told nothing before, and the reason then
        expect([early, said.includes('desk.slow'), desk.reads]).toStrictEqual(['', true, 2]);
    });

    test('ends within its bound, and says so', async () => {
        // Given - a read that never answers
        const desk = new Desk();
        desk.held = true;
        const asked = failing(desk.ask());
        await desk.clock.pass(29_000);

        // Then - who asked is told
        const said = await asked;
        expect(said).toContain('cups.list took more than 29 seconds');
    });

    test('is kept when who asked it left', async () => {
        // Given - a caller that hangs up while its read runs
        const desk = new Desk();
        desk.held = true;
        const [context, leave] = withCancel(background());
        const left = failing(desk.ask(context));
        await settled();
        leave();
        const said = await left;
        expect(said).toContain('nobody waits');
        await desk.release();

        // Then - the next caller has its answer
        const next = await desk.ask();
        expect(next).toBe('one');
        expect(desk.reads).toBe(1);
    });

    test('lets go of the facts nobody looks at past two hundred and fifty-six', async () => {
        // Given - more inputs than the table holds, the first of them looked at
        const desk = new Desk();
        const watched = desk.watch({ input: { name: '0' } });
        await settled();
        for (let at = 1; at < 300; at += 1) {
            await desk.ask(background(), JSON.stringify({ name: String(at) }));
        }
        const before = desk.reads;

        // Then - the one looked at is held, and one asked long ago is read again
        await desk.ask(background(), '{"name":"0"}');
        expect(desk.reads).toBe(before);
        await desk.ask(background(), '{"name":"1"}');
        expect(desk.reads).toBe(before + 1);
        watched.leave();
        await watched.ended;
    });

    test('ends each read with the engine, and begins none after', async () => {
        // Given - a watched fact whose read hangs, crossed by an act, and its engine that ends
        const desk = new Desk();
        const watched = desk.watch();
        desk.held = true;
        await desk.clock.pass(10_000);
        const { reads } = desk;
        const ending = desk.end();
        desk.act(() => undefined);
        await ending;
        const { open } = desk;
        await desk.clock.pass(120_000);
        const said = await failing(desk.ask());

        // Then - the read under way ended before the engine did, and neither the act, the timer nor a call began another
        expect(said).not.toBe('');
        expect([open, reads, desk.reads]).toStrictEqual([0, 2, 2]);
        watched.leave();
        await watched.ended;
    });

    test('reads a watched fact that failed again when an answer would be, and says its failure once', async () => {
        // Given - a fact worth showing four minutes, whose every read fails
        const desk = new Desk({ fresh: { after: ['cups.*'], most: 240 } });
        desk.failure = slow.of('cups');
        const watched = desk.watch();
        await desk.clock.pass(239_000);
        const early = desk.reads;
        await desk.clock.pass(2000);
        const due = desk.reads;
        const failures = watched.told.flatMap(cups);

        // When - an act sets it right a second later
        desk.failure = undefined;
        desk.act(() => undefined);
        await desk.clock.pass(200);

        // Then - it was read once until it was due, told once, and told as it is after the act
        expect([early, due, failures]).toStrictEqual([1, 2, ['!desk.slow']]);
        expect(cups(watched.told.at(-1))).toStrictEqual(['one']);
        watched.leave();
        await watched.ended;
    });

    test('reads together the watched facts that are due within two seconds of each other', async () => {
        // Given - two facts worth showing ten seconds, the second one looked at a second after the first
        const desk = new Desk();
        const first = desk.watch({}, { names: ['a'] });
        await desk.clock.pass(1000);
        const second = desk.watch({}, { names: ['b'] });
        await desk.clock.pass(8900);
        const before = desk.reads;

        // When - the first one is due
        await desk.clock.pass(200);

        // Then - both were read then, and not again a second later
        const together = desk.reads;
        await desk.clock.pass(2000);
        expect([before, together, desk.reads]).toStrictEqual([2, 4, 4]);
        first.leave();
        second.leave();
        await Promise.all([first.ended, second.ended]);
    });
});
