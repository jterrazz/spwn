import { bind, planning } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { Beats, unheld } from '../beats.ts';
import { telling } from '../telling.ts';
import { watching } from '../watching.ts';

// value: a call of the proofs that says when it runs, and fails when told to.
function call(name: string, mark: 'acts' | 'reads', heard: string[], fails = false): Handler {
    return bind(
        {
            answers: wire.any(),
            errors: [],
            example: 'specimen turn',
            inputs: {},
            mark,
            name,
            summary: 'Turn the specimen.',
        },
        async () => {
            heard.push(`${name} runs`);
            if (fails) {
                throw new Error('the specimen broke');
            }
            return await Promise.resolve({});
        },
    );
}

// value: how what was asked failed, in words; empty where it answered.
async function failing(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return '';
    } catch (error) {
        return String(error);
    }
}

function acting(heard: string[]): (act: string) => () => void {
    return (act) => {
        heard.push(`${act} begins`);
        return () => {
            heard.push(`${act} ended`);
        };
    };
}

function watched(heard: string[], handler: Handler): Handler {
    const beats = new Beats({
        jobs: [],
        lane: unheld,
        names: async () => await Promise.resolve([]),
        stopped: async () => await Promise.resolve(false),
    });
    const [found] = watching([handler], beats, {
        acting: acting(heard),
        wake: () => {
            heard.push('wake');
        },
    });
    if (found === undefined) {
        throw new Error('the watch lost the call');
    }
    return found;
}

describe('watching', () => {
    test('an act that failed says that it began and that it ended, before anything wakes', async () => {
        // Given - an act that fails
        const heard: string[] = [];
        const act = watched(heard, call('specimen.turn', 'acts', heard, true));

        // When - it is asked
        const said = await failing(act.invoke(background(), '{}'));

        // Then - it is told on both sides of what it did
        expect(said).toContain('specimen.turn');
        expect(heard).toStrictEqual([
            'specimen.turn begins',
            'specimen.turn runs',
            'specimen.turn ended',
            'wake',
        ]);
    });

    test('a read says nothing, nor does the plan of an act', async () => {
        // Given - a read and an act
        const heard: string[] = [];
        const read = watched(heard, call('specimen.read', 'reads', heard));
        const act = watched(heard, call('specimen.turn', 'acts', heard));

        // When - the one is asked, and the other's plan
        await read.invoke(background(), '{}');
        const plan = planning(background());
        await failing(act.invoke(plan, '{}'));

        // Then - neither is told to have changed anything
        expect(heard.filter((one) => /begins|ended|wake/u.test(one))).toStrictEqual([]);
    });

    test('a line the journal lost is told as a change, before the needs are read again', () => {
        // Given - what the engine is told of its acts
        const heard: string[] = [];
        const told = telling(
            {
                again: () => {
                    heard.push('again');
                },
                ended: () => undefined,
            },
            {
                unwritten: () => {
                    heard.push('unwritten');
                },
            },
            acting(heard),
        );

        // When - the line of an act is missing
        told.unwritten('specimen.turn', true);

        // Then - the need is written between the two sides of a change
        expect(heard).toStrictEqual([
            'specimen.turn begins',
            'unwritten',
            'specimen.turn ended',
            'again',
        ]);
    });
});
