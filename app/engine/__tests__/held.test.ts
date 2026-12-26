import type { Handler } from '@spwn/core/kernel/call/call';
import { background, machineTurn } from '@spwn/core/kernel/confirmation/context';

import { guarded, One } from '../guarded.ts';
import { holds } from '../held.ts';
import { maintenance } from '../maintained.ts';
import { kept } from './__setup__/ground.ts';
import { names, naming, settled } from './__setup__/specimens.ts';

// value: what a call answered or was refused with, as its failure says it, asked with that input and no word.
async function asked(handler: Handler | undefined, input: string): Promise<unknown> {
    const answer = await settled(handler?.invoke(background(), input));
    return answer instanceof Error ? answer.message : answer;
}

const keyed = holds(names);

// value: the line a quit closes the table with.
const quitting = 'engine.quit holds the engine: Spwn closes, and takes no call after it';

// value: a call that answers its name once the promise is let go, saying in `ran` that it started.
function holding(name: string, letGo: Promise<unknown>, ran: string[]): Handler {
    return naming(name, ['image'], async () => {
        ran.push(name);
        await letGo;
        return name;
    });
}

// value: a call that runs until the context it is handed is cancelled, then fails as the program it ran would.
function cancellable(name: string): Handler {
    const declared = naming(name, ['image'], async () => await Promise.resolve(name));
    return {
        invoke: async (context) => {
            const stopped = Promise.withResolvers<undefined>();
            context.signal.addEventListener(
                'abort',
                () => {
                    stopped.reject(new Error(`${name} was ended`));
                },
                { once: true },
            );
            await stopped.promise;
            return name;
        },
        meta: () => declared.meta(),
    };
}

// value: a machine taken for a start the engine makes itself, as what lets it go; none while an act holds it.
function started(one: One, id: string): (() => void) | undefined {
    return machineTurn(maintenance(background(), one), id, `the start of ${id}`)?.release;
}

// invariant: the ends of the lock table: a bare update waits for a fetch it would fetch again, a start of the engine itself
// never passes an act that waits, and an end of the engine cancels the acts that run beside the turn, each told it was interrupted.
describe('held', () => {
    test('a bare update asked while a fetch of macos holds is refused busy by the fetch, and never fetches beside it', async () => {
        // Given - a fetch of macos held until let go, and a wait of 50 ms for keys
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const [update] = guarded(new One(), background(), {
            calls: [holding('images.update', letGo.promise, ran)],
            keyed,
            log: kept(),
            now: () => 86_400_000,
            turn: {
                grace: 50,
                wait: async (ms) => {
                    await Bun.sleep(ms);
                },
            },
        });
        const fetching = asked(update, '{"image":"macos"}');
        await Bun.sleep(20);

        // When - an update that names no image is asked
        const bare = await asked(update, '{}');
        letGo.resolve(undefined);

        // Then - it was refused by the fetch, which alone ran, then ended
        expect([bare, await fetching, ran]).toStrictEqual([
            'engine.busy: another act: Fetching macos, under way since 1970-01-02T00:00:00Z, and this call waited 50 ms for it',
            'images.update',
            ['images.update'],
        ]);
    });

    test('a tell of the permissions asked while a create holds runs at once, beside it, and the create then ends', async () => {
        // Given - a create that holds until let go, and a wait of 50 ms for keys
        const letGo = Promise.withResolvers<undefined>();
        const ran: string[] = [];
        const guards = {
            keyed,
            log: kept(),
            now: () => 0,
            turn: {
                grace: 50,
                wait: async (ms: number) => {
                    await Bun.sleep(ms);
                },
            },
        };
        const one = new One();
        const [create] = guarded(one, background(), {
            ...guards,
            calls: [
                naming('machines.create', ['name', 'image'], async () => {
                    ran.push('machines.create');
                    await letGo.promise;
                    return 'machines.create';
                }),
            ],
        });
        const [tell] = guarded(one, background(), {
            ...guards,
            calls: [
                naming('permissions.tell', [], async () => {
                    ran.push('permissions.tell');
                    return await Promise.resolve('permissions.tell');
                }),
            ],
        });
        const creating = asked(create, '{"name":"dev","image":"ubuntu-24.04"}');
        await Bun.sleep(20);

        // When - the window tells while the create holds, then the create is let go
        const told = await asked(tell, '{}');
        const during = [...ran];
        letGo.resolve(undefined);

        // Then - the tell answered while the create still held, and the create ended
        expect([told, during, await creating]).toStrictEqual([
            'permissions.tell',
            ['machines.create', 'permissions.tell'],
            'machines.create',
        ]);
    });

    test.each(['machines.cp', 'devices.pair'])(
        "this Mac's key asked while %s holds the turn is answered at once, beside it",
        async (long) => {
            // Given - an act that holds the turn until let go
            const letGo = Promise.withResolvers<undefined>();
            const ran: string[] = [];
            const [lasting, key] = guarded(new One(), background(), {
                calls: [
                    holding(long, letGo.promise, ran),
                    holding('devices.key', Promise.resolve(), ran),
                ],
                keyed,
                log: kept(),
                now: () => 0,
                turn: {
                    grace: 50,
                    wait: async (ms) => {
                        await Bun.sleep(ms);
                    },
                },
            });
            const running = asked(lasting, '{}');
            await Bun.sleep(20);

            // When - the key is asked, then the act is let go
            const told = await asked(key, '{}');
            letGo.resolve(undefined);

            // Then - the key was answered while the act still held, and the act ended
            expect([told, ran, await running]).toStrictEqual([
                'devices.key',
                [long, 'devices.key'],
                long,
            ]);
        },
    );

    test('a start of the engine itself is skipped while a delete waits for the turn behind the start of another machine, and the delete then runs', async () => {
        // Given - a start of b that holds, and a delete of dev that waits for the turn behind it
        const one = new One();
        const ran: string[] = [];
        const [remove] = guarded(one, background(), {
            calls: [
                naming('machines.delete', ['name'], async () => {
                    ran.push('machines.delete');
                    return await Promise.resolve('machines.delete');
                }),
            ],
            keyed,
            log: kept(),
            now: () => 0,
        });
        const other = started(one, 'b');
        const deleting = asked(remove, '{"name":"dev"}');
        await Bun.sleep(20);

        // When - the engine would start dev while the delete waits, then the start of b ends
        const skipped = started(one, 'dev');
        const before = [...ran];
        skipped?.();
        other?.();

        // Then - the start of dev was skipped, and the delete ran once the start of b ended
        expect([typeof other, typeof skipped, before, await deleting]).toStrictEqual([
            'function',
            'undefined',
            [],
            'machines.delete',
        ]);
    });

    test('a close lists the acts that run beside the turn, cancels each, and each is refused interrupted by its name and the end', async () => {
        // Given - a fetch of macos that runs until it is cancelled
        const one = new One();
        const [fetch] = guarded(one, background(), {
            calls: [cancellable('images.update')],
            keyed,
            log: kept(),
            now: () => 0,
        });
        const fetching = asked(fetch, '{"image":"macos"}');
        await Bun.sleep(20);

        // When - the table is closed by a quit while the fetch runs
        const running = one.running();
        one.close(quitting);
        const refused = await fetching;

        // Then - the fetch was listed, then told it was interrupted by the quit, and nothing runs after
        expect([running, refused, one.running()]).toStrictEqual([
            ['images.update of macos, next-macos'],
            `engine.interrupted: images.update of macos, next-macos: ${quitting}`,
            [],
        ]);
    });
});
