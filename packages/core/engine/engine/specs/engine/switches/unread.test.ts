import { background } from '../../../../../kernel/confirmation/context.ts';
import { composed, toldOf } from '../../../__tests__/engine/switches/composed.ts';
import type { Ground } from '../../../__tests__/engine/switches/composed.ts';
import { holds, watched } from '../../../__tests__/engine/switches/watcher.ts';

const none = (): Ground => ({ declared: '', follows: '' });

const exampleOnDev = 'machine/dev/example';

describe('unread', () => {
    test('a switch that cannot be read starts nothing: calls, pages, jobs and checks each say why, and a part that opts in still answers', async () => {
        // Given - dev follows a file whose lines of three parts cannot be read, then is gone, its memory holding the watcher off
        const on = none();
        const { beats, run } = await composed(on);
        await run('extensions', 'off', 'watcher', '--machine', 'dev');
        on.follows = 'Machinefile';
        on.declared = '{"example":"maybe","probe":"maybe","watcher":"maybe"}';
        watched.splice(0);
        const told: string[] = [];

        // When - a call, a page and the needs are asked, and the clock and the beat run its jobs
        const call = await toldOf(run, 'probe', 'turned', '--on', 'dev');
        const page = await toldOf(run, 'pages', 'read', exampleOnDev);
        on.declared = 'gone';
        const needs = await toldOf(run, 'needs', 'list');
        for (const at of [0, 60_000, 60_500, 120_000]) {
            await beats.tick(background(), at, (one) => {
                told.push(one);
            });
        }
        const beaten = await toldOf(run, 'engine', 'beat', 'dev');
        const chosen = await toldOf(run, 'chosen', 'enable', '--on', 'dev', '--confirm', 'lab');

        // Then - each says the switch could not be read, nothing ran, and the part that opts in is not stopped by it
        expect([
            call[2].startsWith(
                'engine.switch-unread: probe on dev: engine.bad-switches: probe: maybe',
            ),
            page[1].includes('"marked":"engine.switch-unread"'),
            needs[1].includes('this check could not be read: whether the extension is on'),
            beaten[2].includes('engine.switch-unread'),
            chosen[2].startsWith('confirmation.mismatch'),
        ]).toStrictEqual([true, true, true, true, true]);
        expect(
            told.filter((one) => one.startsWith('watcher.watch on dev was not run')),
        ).toHaveLength(2);
        expect(watched).toStrictEqual([]);
    });

    test('a switch asked for its plan says what would change on that machine alone, and changes nothing', async () => {
        // Given - the watcher on, on dev
        const on = none();
        const { run } = await composed(on);
        const off = ['extensions', 'off', 'watcher', '--machine', 'dev'];

        // When - turning it off is planned, then asked, then planned again, then planned where a file names it
        const planned = await toldOf(run, ...off, '--plan');
        const between = [...watched];
        const beaten = await toldOf(run, 'engine', 'beat', 'dev');
        await run(...off);
        const again = await toldOf(run, ...off, '--plan');
        on.follows = 'Machinefile';
        on.declared = '{"watcher":"on"}';
        const named = await toldOf(run, ...off, '--plan');

        // Then - the plan names dev and its job ran on, a second says nothing would change, and a file refuses it
        expect(planned[1]).toContain('stop on dev, and on no other machine');
        expect(between).toStrictEqual([]);
        expect(beaten[1]).toContain('watcher.watch');
        expect(again[1]).toContain('watcher is already off on dev');
        expect(named[2]).toStartWith('engine.declared: Machinefile: watcher: off');
    });

    test('a part that does not let go is said, stays off, and is let go by the same command once', async () => {
        // Given - the watcher, whose hold on dev refuses to be let go
        const { run } = await composed(none());
        holds(true);

        // When - it is turned off, then turned off again once its hold answers
        const first = await toldOf(run, 'extensions', 'off', 'watcher', '--machine', 'dev');
        const beaten = await toldOf(run, 'engine', 'beat', 'dev');
        holds(false);
        const second = await toldOf(run, 'extensions', 'off', 'watcher', '--machine', 'dev');

        // Then - the first says what is left, no job of it ran between, and the second let it go
        expect(first[0]).not.toBe(0);
        expect(first[2]).toStartWith('engine.not-let-go: watcher on dev: ');
        expect(beaten[1]).not.toContain('watcher.watch');
        expect(second).toStrictEqual([0, '{"extension":"watcher","machine":"dev","on":false}', '']);
        expect(watched).toStrictEqual(['leaves dev', 'leaves dev']);
    });
});
