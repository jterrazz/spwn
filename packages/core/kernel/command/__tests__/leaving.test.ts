import { bind, bindPlan, planning } from '../../call/call.ts';
import type { Handler } from '../../call/call.ts';
import { given, named } from '../../confirmation/confirmation.ts';
import { background, withCancel } from '../../confirmation/context.ts';
import type { Context } from '../../confirmation/context.ts';
import { held } from '../../failure/failure.ts';
import { haltingOn } from '../halting.ts';
import { GoesOnError } from '../leaving.ts';
import type { Dialled } from '../lines.ts';
import { lines } from '../lines.ts';
import { cancelLost } from '../modes.ts';
import { remote } from '../wire.ts';
import { pipe, servedOn } from './support/connection.ts';
import { erase, greeting, nobody, status } from './support/specimens.ts';
import type { Greeting } from './support/specimens.ts';
import { failure } from './support/told.ts';

const encoder = new TextEncoder();

type Carrying = { readonly begun: Promise<undefined>; readonly call: Handler; ended: boolean };

// value: a call that halts: it runs until its context ends, then refuses, or answers by itself after a moment.
function carrying(halts: ((input: { readonly wait: string }) => boolean) | true = true): Carrying {
    const begun = Promise.withResolvers<undefined>();
    const told: { ended: boolean } = { ended: false };
    const run = async (context: Context): Promise<Greeting> => {
        begun.resolve(undefined);
        for (let beat = 0; beat < 20 && !context.signal.aborted; beat += 1) {
            await Bun.sleep(10);
        }
        if (context.signal.aborted) {
            told.ended = true;
            throw nobody.of('stopped');
        }
        return { heard: null, text: 'carried' };
    };
    const call = bindPlan(
        {
            answers: greeting,
            errors: [nobody],
            example: 'specimen carry',
            halts,
            inputs: { wait: { help: 'wait', how: 'switch' } },
            mark: 'plans',
            name: 'specimen.carry',
            summary: 'Carry until asked to stop.',
        },
        run,
        async () => await Promise.resolve({ steps: [], writes: [] }),
    );
    return Object.assign(told, { begun: begun.promise, call });
}

// value: whether a call asked with that line was ended once its reader did what is given.
async function left(line: string, leave: (here: Dialled) => void, carried: Carrying = carrying()) {
    const [here, there] = pipe();
    const served = servedOn(there, [carried.call]);
    here.write(encoder.encode(`${line}\n`));
    await carried.begun;
    leave(here);
    await served;
    return carried.ended;
}

function closes(here: Dialled): void {
    here.close();
}

function says(here: Dialled): void {
    here.write(encoder.encode('{"cancel":true}\n'));
}

// value: what a person who goes is told of a call the engine has not answered, and whether it was asked at all.
async function heard(call: Handler, context: Context, early = false) {
    const [here, there] = pipe();
    const [asking, cancel] = withCancel(context);
    const asked = remote(call.meta(), async () => {
        if (early) {
            cancel();
        }
        return await Promise.resolve(here);
    }).invoke(asking, '{"name":"letter"}');
    const line = await lines(there).next();
    cancel();
    there.close();
    try {
        return [line !== undefined, await asked];
    } catch (error) {
        return [line !== undefined, error instanceof GoesOnError ? error.meta.name : error];
    }
}

// value: an act no word is asked for.
const resting = bind(
    {
        answers: greeting,
        errors: [],
        example: 'specimen rest',
        inputs: {},
        mark: 'acts',
        name: 'specimen.rest',
        summary: 'Rest a while.',
    },
    async (): Promise<Greeting> => await Promise.resolve({ heard: null, text: 'rested' }),
);

const plain = '{"call":"specimen.carry"}';
const attended = '{"call":"specimen.carry","attended":true}';
const waiting = '{"call":"specimen.carry","attended":true,"input":{"wait":"true"}}';

const waits = ({ wait }: { readonly wait: string }): boolean => wait === 'true';

// invariant: a person who goes ends what they asked, by a word or by their connection; a face that says nobody attends
// ends nothing by going.
describe('leaving', () => {
    test('a call a person attends ends when they go or say so, and no other does', async () => {
        // Given - one call, asked with and without a person who attends it
        const ways = [await left(attended, says), await left(attended, closes)];
        const window = await left(plain, closes);

        // Then - it ends by the word and by the going of the one who attends, never by a window that closes
        expect(ways).toStrictEqual([true, true]);
        expect(window).toBe(false);
    });

    test('a call that halts for some inputs alone ends when its person goes for those, and goes on for the others', async () => {
        // Given - a call that halts when it is told to wait

        // When - its person goes, having told it to wait or not
        const ended = [
            await left(waiting, closes, carrying(waits)),
            await left(attended, closes, carrying(waits)),
        ];
        const heardOf = await heard(carrying(waits).call, background());

        // Then - only the one that waits ends, and the other is told to go on
        expect([ended, heardOf]).toStrictEqual([
            [true, false],
            [true, 'specimen.carry'],
        ]);
    });

    test('a person who cancels is told how what they asked ended', async () => {
        // Given - the call asked across the socket, as the command line asks it
        const carried = carrying();
        const asked = remote(carried.call.meta(), async () => {
            const [here, there] = pipe();
            void servedOn(there, [carried.call]);
            return await Promise.resolve(here);
        });
        const [context, cancel] = withCancel(background());

        // When - the person cancels while it runs
        const refused = failure(asked.invoke(context, '{}'));
        await carried.begun;
        cancel();

        // Then - what the engine says of it is what they are told
        const said = await refused;
        expect([said?.mode.code, said?.subject]).toStrictEqual([nobody.code, 'stopped']);
    });

    // invariant: a cancel is heard as sent once it left, and as too late once the call answered all the same.
    test.each([
        ['ended by it', false, [false]],
        ['that ended before it', true, [false, true]],
    ])('the cancel of a call %s is heard', async (_case, answers, expected) => {
        // Given - a call that halts, asked across the socket
        const begun = Promise.withResolvers<undefined>();
        const { call } = carrying();
        const asked = {
            invoke: async (context: Context) => {
                begun.resolve(undefined);
                await Bun.sleep(30);
                if (context.signal.aborted && !answers) {
                    throw nobody.of('stopped');
                }
                return { heard: null, text: 'carried' };
            },
            meta: call.meta,
        };
        const told: boolean[] = [];
        const [context, cancel] = withCancel(
            haltingOn(background(), (_meta, ended) => {
                told.push(ended);
            }),
        );
        const far = remote(call.meta(), async () => {
            const [here, there] = pipe();
            void servedOn(there, [asked]);
            return await Promise.resolve(here);
        });

        // When - the person cancels while it runs
        const done = Promise.allSettled([far.invoke(context, '{}')]);
        await begun.promise;
        cancel();
        await done;

        // Then - it is heard once sent, and once more when it came too late
        expect(told).toStrictEqual(expected);
    });

    test('an engine that goes once it was asked to cancel leaves its end unknown', async () => {
        // Given - a call that halts, whose person cancels before the engine goes
        const [asked, refused] = await heard(carrying().call, background());

        // Then - nothing is said to have ended or to be gone
        expect([asked, held(refused)?.mode.code]).toStrictEqual([true, cancelLost.code]);
    });

    test('an act that runs without the one who left is told to go on, and nothing else is', async () => {
        // Given - an act, one given its word, one given its name, one with neither, a plan and a read
        const here = background();
        const yes = given(here);
        const goes = await Promise.all([
            heard(resting, here),
            heard(erase, yes),
            heard(erase, named(here, 'letter')),
        ]);
        const stays = await Promise.all([
            heard(erase, here),
            heard(erase, planning(yes)),
            heard(status, here),
        ]);

        // When - the person had left before it was asked
        const never = await heard(resting, here, true);

        // Then - only what the engine goes on doing is said, and what was never asked is not
        expect(goes).toStrictEqual([
            [true, 'specimen.rest'],
            [true, 'specimen.erase'],
            [true, 'specimen.erase'],
        ]);
        expect(stays).toStrictEqual([
            [true, undefined],
            [true, undefined],
            [true, undefined],
        ]);
        expect(never).toStrictEqual([false, undefined]);
    });
});
