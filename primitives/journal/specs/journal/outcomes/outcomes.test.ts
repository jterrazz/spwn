import { Program } from '@spwn/core/kernel/command/command';

import { compose } from '../../../composition.ts';
import { before, brokeAct, clocked, closedShelf, context, noon, refusedAct, waitsAct } from '../__setup__/acts.ts';

const shown = String.raw`{"lines":[{"at":"2026-11-30T09:00:00Z","call":"machine.start","outcome":"done"},{"at":"2026-11-30T11:00:00Z","call":"machine.delete","outcome":"refused","failure":"machine.no-machine"},{"at":"2026-11-30T11:59:00Z","call":"machine.start","outcome":"failed","failure":"machine.start-failed"}],"damaged":[]}`;
const sinceAnHour = String.raw`{"lines":[{"at":"2026-11-30T11:00:00Z","call":"machine.delete","outcome":"refused","failure":"machine.no-machine"},{"at":"2026-11-30T11:59:00Z","call":"machine.start","outcome":"failed","failure":"machine.start-failed"}],"damaged":[]}`;

describe('outcomes', () => {
    test('testEveryDeclaredOutcomeOfTheJournal', async () => {
        // Given - four acts kept, one waiting for its word, and a journal over a memory that is not open
        const { at, journal } = clocked();
        for (const [when, name, ended] of [
            [before(180), 'machine.start', undefined],
            [before(60), 'machine.delete', refusedAct.of('lab')],
            [before(1), 'machine.start', brokeAct.because('dev', new Error('tart said no'))],
            [noon, 'machine.delete', waitsAct.of('dev')],
        ] as const) {
            at(when);
            await journal.keep(context, name, ended);
        }
        at(noon);
        const unread = compose(closedShelf(), () => noon);
        const outcomes = [
            ['journal.show', 'done', journal, ['journal', 'show'], 0, `${shown}\n`, ''],
            ['journal.show', 'done, since an hour', journal, ['journal', 'show', '--since', '1h'], 0, `${sinceAnHour}\n`, ''],
            ['journal.show', 'journal.bad-since', journal, ['journal', 'show', '--since', '1w'], 2, '', 'journal.bad-since: 1w'],
            ['journal.show', 'journal.unread', unread, ['journal', 'show'], 1, '', 'journal.unread: the journal: the memory is not open'],
            ['journal.kept', 'done', journal, ['journal', 'kept'], 0, '{"lines":10000,"days":30}\n', ''],
        ] as const;

        // When - each is asked through the command derived from its declaration
        const told = await Promise.all(
            outcomes.map(async ([, , held, args]) => await new Program({ calls: held.calls, name: 'spwn' }).told(context, args)),
        );

        // Then - what the command answers is exact, and every declared outcome of every call is proven
        expect(told).toStrictEqual(outcomes.map(([, , , , exit, answered, refused]) => [exit, answered, refused]));
        const proven = new Set(outcomes.map(([call, outcome]) => `${call} ${outcome}`));
        const owed = journal.calls.flatMap((handler) => {
            const meta = handler.meta();
            return [`${meta.name} done`, ...meta.errors.map((mode) => `${meta.name} ${mode.code}`)];
        });
        expect(owed.filter((one) => !proven.has(one))).toStrictEqual([]);
    });
});
