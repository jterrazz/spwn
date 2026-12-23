import { bind, bindPlan } from '../../../../../kernel/call/call.ts';
import type { Handler, Plan, Plans } from '../../../../../kernel/call/call.ts';
import { foreseeing } from '../../../../../kernel/call/foreseen.ts';
import { planning } from '../../../../../kernel/call/planning.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { marked, personAsked, shownAs } from '../../../../../kernel/confirmation/known.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { noMachine } from '../../../../host/modes.ts';
import { standing } from '../../../internal/application/standing.ts';

const context = background();
const onDev = '{"machine":"dev"}';

const machine = { help: 'the machine it acts on', how: 'flag' } as const;

const emptied: Plans<{ readonly machine: typeof machine }, object> = {
    answers: wire.document('emptied', {}),
    confirm: () => ({ consequence: 'the folder is emptied' }),
    errors: [],
    example: 'specimen empty --on dev --yes',
    inputs: { machine },
    mark: 'plans',
    name: 'specimen.empty',
    summary: 'Empty a folder.',
};

// value: what a proof changes between a question and its answer: the creation of dev and what the call would empty,
// and what it did.
type Ground = { creation: string; did: string[]; folder: string };

// value: the mark the window was shown a machine of that creation with, none for one it cannot tell.
const shownWith = (creation: string): string =>
    creation.startsWith('dev@') ? marked(['shown', creation]) : '';

// value: a call on dev that empties the folder the ground holds, its yes held to that machine: one that is asked by its
// words alone, and one whose person is asked with its plan.
function emptying(way: 'planned' | 'worded'): readonly [Ground, Handler] {
    const ground: Ground = { creation: 'dev@1', did: [], folder: '~/old' };
    const run = async (): Promise<object> => {
        ground.did.push(`${ground.creation} ${ground.folder}`);
        return await Promise.resolve({});
    };
    const plan = async (): Promise<Plan> =>
        await Promise.resolve({
            seen: marked([ground.folder]),
            steps: [`Empty ${ground.folder}`],
            writes: [ground.folder],
        });
    const call =
        way === 'planned'
            ? bindPlan(emptied, run, plan, foreseeing(plan))
            : bind({ ...emptied, mark: 'confirm' }, run);
    const creation = async (): Promise<string> => {
        if (ground.creation === 'gone') {
            throw noMachine.of('dev');
        }
        if (ground.creation === 'unread') {
            throw new Error('the record cannot be read');
        }
        return await Promise.resolve(ground.creation);
    };
    const known = async (): Promise<string> => await Promise.resolve(shownWith(ground.creation));
    return [ground, standing(call, { creation, known })];
}

type Told = { readonly code: string; readonly seen: string; readonly subject: string };

async function told(handler: Handler, on: Context): Promise<Told> {
    try {
        await handler.invoke(on, onDev);
        return { code: 'ran', seen: '', subject: '' };
    } catch (error) {
        const { mode, seen, subject } = from(error);
        return { code: mode.code, seen, subject };
    }
}

async function shownIn(handler: Handler): Promise<string> {
    const plan = await handler.invoke(planning(context), onDev);
    return typeof plan === 'object' && plan !== null && 'seen' in plan ? String(plan.seen) : '';
}

// value: the yes of a person or of the window, with the mark of what it was shown.
const yes = (seen: string): Context => given(shownAs(context, seen));

const ways = ['worded', 'planned'] as const;

// invariant: a yes stands for the very machine it was asked on, and where no machine can be told from the next, for none.
describe('standing', () => {
    test.each(ways)(
        'the yes of a person to a %s question on dev empties nothing on a dev made again since',
        async (way) => {
            // Given - a person asked at a terminal, then dev made again under its name
            const [ground, handler] = emptying(way);
            const asked = await told(handler, personAsked(context));
            ground.creation = 'dev@2';

            // When - their yes comes back, then their yes to the question as it is now
            const refused = await told(handler, yes(asked.seen));
            const before = [...ground.did];
            const then = await told(handler, yes(refused.seen));

            // Then - the first did nothing and said why, and the second was heard
            expect([asked.code, refused.code]).toStrictEqual([
                'confirmation.needed',
                'confirmation.changed',
            ]);
            expect(refused.subject).toStartWith(
                'dev is another machine now, made under that name since; the folder is emptied',
            );
            expect([before, then.code, ground.did]).toStrictEqual([[], 'ran', ['dev@2 ~/old']]);
        },
    );

    test('the yes of a person to a plan that changed since does nothing, and says the plan as it is now', async () => {
        // Given - a person asked to empty one folder, which is another one since
        const [ground, handler] = emptying('planned');
        const asked = await told(handler, personAsked(context));
        ground.folder = '~/photos';

        // When - their yes comes back
        const refused = await told(handler, yes(asked.seen));

        // Then - nothing ran, and the new folder is said
        expect([asked.subject, refused.code, ground.did]).toStrictEqual([
            'the folder is emptied; Empty ~/old',
            'confirmation.changed',
            [],
        ]);
        expect(refused.subject).toBe('the folder is emptied; Empty ~/photos');
    });

    test.each(ways)(
        'the yes of a person to a %s question runs when nothing changed',
        async (way) => {
            // Given - a person asked at a terminal
            const [ground, handler] = emptying(way);
            const asked = await told(handler, personAsked(context));

            // When - their yes comes back
            const ran = await told(handler, yes(asked.seen));

            // Then - it ran once
            expect([ran.code, ground.did]).toStrictEqual(['ran', ['dev@1 ~/old']]);
        },
    );

    test('the mark of a plan read in the window holds the machine it was read on', async () => {
        // Given - a plan of dev, which the window keeps the mark of
        const [ground, handler] = emptying('planned');
        const seen = await shownIn(handler);

        // When - dev is made again before the yes, then the window reads its plan again and is told yes
        ground.creation = 'dev@2';
        const refused = await told(handler, yes(seen));
        const before = [...ground.did];
        const again = await shownIn(handler);
        const ran = await told(handler, yes(again));

        // Then - the first yes did nothing and was handed the mark of the new plan, whose own yes ran
        expect(seen).toMatch(/^[0-9a-f]{16}$/u);
        expect([refused.code, refused.subject, refused.seen, before]).toStrictEqual([
            'confirmation.changed',
            'Empty ~/old',
            again,
            [],
        ]);
        expect([ran.code, ground.did]).toStrictEqual(['ran', ['dev@2 ~/old']]);
    });

    test('the mark of a machine holds a yes given in the window to a call that has no plan', async () => {
        // Given - a question the window asked beside dev as it was shown, then dev made again
        const [ground, handler] = emptying('worded');
        const seen = shownWith(ground.creation);
        const heard = await told(handler, yes(seen));
        ground.creation = 'dev@2';

        // When - the same yes comes back, then the yes to dev as it is now
        const refused = await told(handler, yes(seen));
        const before = [...ground.did];
        const ran = await told(handler, yes(refused.seen));

        // Then - only the yes of each very machine ran
        expect([heard.code, refused.code, refused.subject]).toStrictEqual([
            'ran',
            'confirmation.changed',
            'dev changed since it was shown',
        ]);
        expect([before, ran.code, ground.did]).toStrictEqual([
            ['dev@1 ~/old'],
            'ran',
            ['dev@1 ~/old', 'dev@2 ~/old'],
        ]);
    });

    test('the mark of a machine alone is no yes to a call whose plan has a mark of its own', async () => {
        // Given - a call that says what it would empty, and the mark dev was shown with
        const [ground, handler] = emptying('planned');

        // When - a yes comes with that mark alone
        const refused = await told(handler, yes(shownWith(ground.creation)));

        // Then - nothing ran, and the plan is said
        expect([refused.code, refused.subject, ground.did]).toStrictEqual([
            'confirmation.changed',
            'Empty ~/old',
            [],
        ]);
    });

    test.each(['unread', ''])(
        'a machine whose creation is "%s" is a doubt: no question, no plan and no yes gets through',
        async (creation) => {
            // Given - a question and a plan of dev, whose creation cannot be told any more
            const [ground, handler] = emptying('planned');
            const asked = await told(handler, personAsked(context));
            const seen = await shownIn(handler);
            ground.creation = creation;

            // When - it is asked, planned and told yes
            const codes = [
                await told(handler, personAsked(context)),
                await told(handler, planning(context)),
                await told(handler, yes(asked.seen)),
                await told(handler, yes(seen)),
            ].map(({ code }) => code);

            // Then - each says it, and nothing ran
            expect(new Set(codes)).toStrictEqual(new Set(['confirmation.untold']));
            expect(ground.did).toStrictEqual([]);
        },
    );

    test('a machine deleted between the question and the yes is not the one asked about', async () => {
        // Given - a person asked about dev, deleted since
        const [ground, handler] = emptying('worded');
        const asked = await told(handler, personAsked(context));
        ground.creation = 'gone';

        // When - their yes comes back
        const refused = await told(handler, yes(asked.seen));

        // Then - nothing ran
        expect([refused.code, ground.did]).toStrictEqual(['confirmation.changed', []]);
    });

    test('the word of a script, which was shown nothing, runs at once whatever cannot be read', async () => {
        // Given - a machine whose creation cannot be read
        const [ground, handler] = emptying('planned');
        ground.creation = 'unread';

        // When - a script gives its yes with no mark, and one gives none
        const ran = await told(handler, given(context));
        const refused = await told(handler, context);

        // Then - the first ran, and the second is told what it always was
        expect([ran.code, ground.did]).toStrictEqual(['ran', ['unread ~/old']]);
        expect(refused).toStrictEqual({
            code: 'confirmation.needed',
            seen: '',
            subject: 'the folder is emptied',
        });
    });

    test('a plan of a call that names no machine keeps the mark it was given, and runs with it', async () => {
        // Given - the same call, asked of no machine
        const [ground, handler] = emptying('planned');
        ground.creation = 'unread';
        const plan = await handler.invoke(planning(context), '{}');

        // When - the yes comes with the mark its plan carried
        await handler.invoke(yes(marked([ground.folder])), '{}');

        // Then - that mark is the plan's own, and the call ran
        expect(plan).toMatchObject({ seen: marked([ground.folder]) });
        expect(ground.did).toStrictEqual(['unread ~/old']);
    });

    test('no mark says the machine or the folder it stands for', async () => {
        // Given - a question and a plan on dev
        const [, handler] = emptying('planned');

        // When - the marks of both are read
        const { seen } = await told(handler, personAsked(context));
        const plan = await shownIn(handler);

        // Then - they are digests alone
        expect(seen).toMatch(/^kept:[0-9a-f]{16}\.[0-9a-f]{16}$/u);
        expect(plan).toMatch(/^[0-9a-f]{16}$/u);
    });
});
