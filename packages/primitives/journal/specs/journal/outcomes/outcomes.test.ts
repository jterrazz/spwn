import { Program } from '@spwn/core/kernel/command/command';
import type { Exit } from '@spwn/core/kernel/failure/failure';

import {
    before,
    brokeAct,
    clocked,
    closedShelf,
    context,
    noon,
    refusedAct,
    waitsAct,
} from '../../../__tests__/journal/acts.ts';
import { compose } from '../../../composition.ts';
import type { Journal } from '../../../composition.ts';

const shown = String.raw`{"lines":[{"at":"2026-11-30T09:00:00Z","call":"machine.start","outcome":"done"},{"at":"2026-11-30T11:00:00Z","call":"machine.delete","outcome":"refused","sentence":"no machine of that name","failure":"machine.no-machine"},{"at":"2026-11-30T11:59:00Z","call":"machine.start","outcome":"failed","sentence":"it did not start","failure":"machine.start-failed"}],"damaged":[]}`;
const sinceAnHour = String.raw`{"lines":[{"at":"2026-11-30T11:00:00Z","call":"machine.delete","outcome":"refused","sentence":"no machine of that name","failure":"machine.no-machine"},{"at":"2026-11-30T11:59:00Z","call":"machine.start","outcome":"failed","sentence":"it did not start","failure":"machine.start-failed"}],"damaged":[]}`;

// value: one declared outcome of a call: the call, how it ends, the journal it is asked of, the words of its command,
// and the status, the answer and the refusal the command tells.
type Outcome = {
    readonly answered: string;
    readonly args: readonly string[];
    readonly call: string;
    readonly exit: Exit;
    readonly journal: Journal;
    readonly outcome: string;
    readonly refused: string;
};

// value: a journal that kept four acts, the last one waiting for its word, and the journal of a memory that is not open.
async function acted(): Promise<{ readonly kept: Journal; readonly unread: Journal }> {
    const { at, journal } = clocked();
    const acts = [
        { ended: undefined, name: 'machine.start', when: before(180) },
        { ended: refusedAct.of('lab'), name: 'machine.delete', when: before(60) },
        {
            ended: brokeAct.because('dev', new Error('tart said no')),
            name: 'machine.start',
            when: before(1),
        },
        { ended: waitsAct.of('dev'), name: 'machine.delete', when: noon },
    ];
    for (const act of acts) {
        at(act.when);
        await journal.keep(context, act.name, act.ended);
    }
    at(noon);
    return { kept: journal, unread: compose(closedShelf(), () => noon) };
}

// value: every declared outcome of the two calls, with what the command tells of each.
function outcomes(kept: Journal, unread: Journal): readonly Outcome[] {
    const base: Pick<Outcome, 'answered' | 'exit' | 'refused'> = {
        answered: '',
        exit: 0,
        refused: '',
    };
    return [
        {
            ...base,
            answered: `${shown}\n`,
            args: ['journal', 'show'],
            call: 'journal.show',
            journal: kept,
            outcome: 'done',
        },
        {
            ...base,
            answered: `${sinceAnHour}\n`,
            args: ['journal', 'show', '--since', '1h'],
            call: 'journal.show',
            journal: kept,
            outcome: 'done, since an hour',
        },
        {
            ...base,
            args: ['journal', 'show', '--since', '1w'],
            call: 'journal.show',
            exit: 2,
            journal: kept,
            outcome: 'journal.bad-since',
            refused: 'journal.bad-since: 1w',
        },
        {
            ...base,
            args: ['journal', 'show'],
            call: 'journal.show',
            exit: 1,
            journal: unread,
            outcome: 'journal.unread',
            refused: 'journal.unread: the journal: the memory is not open',
        },
        {
            ...base,
            answered: '{"lines":10000,"days":30}\n',
            args: ['journal', 'kept'],
            call: 'journal.kept',
            journal: kept,
            outcome: 'done',
        },
    ];
}

describe('outcomes', () => {
    test('testEveryDeclaredOutcomeOfTheJournal', async () => {
        // Given - four acts kept, one waiting for its word, and a journal over a memory that is not open
        const { kept, unread } = await acted();
        const table = outcomes(kept, unread);

        // When - each outcome is asked through the command derived from its declaration
        const told = await Promise.all(
            table.map(
                async (one) =>
                    await new Program({ calls: one.journal.calls, name: 'spwn' }).told(
                        context,
                        one.args,
                    ),
            ),
        );

        // Then - what the command answers is exact, and every declared outcome of every call is proven
        expect(told).toStrictEqual(table.map((one) => [one.exit, one.answered, one.refused]));
        const proven = new Set(table.map((one) => `${one.call} ${one.outcome}`));
        const owed = kept.calls.flatMap((handler) => {
            const meta = handler.meta();
            return [`${meta.name} done`, ...meta.errors.map((mode) => `${meta.name} ${mode.code}`)];
        });
        expect(owed.filter((one) => !proven.has(one))).toStrictEqual([]);
    });
});
