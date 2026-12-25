import { background, withCancel, withStop } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { cancelled, cancelledLeft } from '../../../contract/cancelled.ts';
import { hostFailed } from '../../../contract/modes.ts';
import { base, builder, code, devGuest, from, images, older, plant } from '../__setup__/images.ts';
import { engine, fetchedAt, held, listed, names } from '../__setup__/replaced.ts';

const context = background();

// value: a call as an engine runs it, and the cancel a person asks of it: their stop first, then the end of the call.
function cancellable(): readonly [Context, () => void] {
    const [stoppable, stop] = withStop(context);
    const [asked, end] = withCancel(stoppable);
    return [
        asked,
        () => {
            stop();
            end();
        },
    ];
}

// value: that act of the technology, before which a person cancels; `broken` for one the cancel cuts.
function before(
    technology: Technology,
    act: 'delete' | 'fetch' | 'rename',
    cancel: () => void,
    broken = false,
): void {
    const real: unknown = technology[act].bind(technology);
    Object.assign(technology, {
        [act]: async (...args: unknown[]): Promise<unknown> => {
            cancel();
            if (broken || typeof real !== 'function') {
                throw new Error(`the ${act} was cut`);
            }
            const done: unknown = await Reflect.apply(real, technology, args);
            return done;
        },
    });
}

async function said(done: Promise<unknown>): Promise<readonly [string, string]> {
    try {
        await done;
    } catch (error) {
        return [failure(error)?.mode.code ?? '', String(error)];
    }
    return ['', ''];
}

describe('cancelled', () => {
    test.each(names)(
        '%s cancelled as its copy is fetched is told as cancelled, and is as it was',
        async (name) => {
            // Given - the image held, and a person who cancels in the fetch
            const { ask, before: kept, built, guest, shelf, technology } = await held(name);
            const [asked, cancel] = cancellable();
            before(technology, 'fetch', cancel, true);

            // When - it is asked for again
            const [refused, words] = await said(ask(name, asked));

            // Then - no step is said to have failed, and nothing changed
            expect([
                refused,
                words.includes('the fetch was cut'),
                await technology.identity(context, name),
                await listed(technology),
                await shelf.all(context),
                [...built.made.keys()],
            ]).toStrictEqual([
                cancelled.code,
                false,
                guest,
                ['neighbor', name].toSorted(),
                kept,
                [],
            ]);
        },
    );

    test('a build cancelled in its image phase leaves no build guest', async () => {
        // Given - dev held, and a person who cancels while its recipe runs
        const { ask, before: kept, built, shelf, technology } = await held('dev');
        const [asked, cancel] = cancellable();
        const { baked } = built;
        Object.defineProperty(built, 'fail', {
            get: () => {
                cancel();
                return new Error('the machine could not be reached');
            },
        });

        // When - it is built again
        const [refused, words] = await said(ask('dev', asked));

        // Then - it is told as cancelled, and dev is as it was
        expect(baked).toHaveLength(1);
        expect([
            refused,
            words.includes('could not be reached'),
            await listed(technology),
            [...built.made.keys()],
            await shelf.all(context),
        ]).toStrictEqual([cancelled.code, false, ['dev', 'neighbor'], [], kept]);
    });

    test.each(names)('%s cancelled once its copy is whole loses the copy', async (name) => {
        // Given - the image held, and a person who cancels in the last act before the swap
        const { ask, guest, technology } = await held(name);
        const [asked, cancel] = cancellable();
        before(technology, name === 'dev' ? 'delete' : 'fetch', cancel);

        // When - it is asked for again
        const refused = await code(ask(name, asked));

        // Then - the copy never took its place
        expect([
            refused,
            await technology.identity(context, name),
            await listed(technology),
            technology.asked().some((act) => act.startsWith('rename')),
        ]).toStrictEqual([cancelled.code, guest, ['neighbor', name].toSorted(), false]);
    });

    // invariant: a swap is never cut half way: a cancel that comes in it waits for its end, and is answered done.
    test.each(names)('%s cancelled in its swap is replaced', async (name) => {
        // Given - the image held, and a person who cancels as the copy takes its name
        const { ask, guest, technology } = await held(name);
        const [asked, cancel] = cancellable();
        before(technology, 'rename', cancel);

        // When - it is asked for again
        const done = await code(ask(name, asked));

        // Then - it answers as if nobody had cancelled
        const now = await technology.identity(context, name);
        expect([done, now === guest, await listed(technology)]).toStrictEqual([
            '',
            false,
            ['neighbor', name].toSorted(),
        ]);
    });

    test('a swap that fails after a cancel is told as the failure it is', async () => {
        // Given - macos held, and a rename that fails as a person cancels
        const { ask, technology } = await held('macos');
        const [asked, cancel] = cancellable();
        before(technology, 'rename', cancel, true);

        // When - it is asked for again
        const [refused, words] = await said(ask('macos', asked));

        // Then - it is no cancel, and says where the whole copy is
        expect(refused).toBe(hostFailed.code);
        expect(words).toContain('whole in next-macos');
    });

    test('what a cancelled build could not remove is named', async () => {
        // Given - dev held, a person who cancels in the image phase, and a build guest that cannot be deleted
        const { ask, built, technology } = await held('dev');
        const [asked, cancel] = cancellable();
        Object.defineProperty(built, 'fail', {
            get: () => {
                cancel();
                return new Error('cut');
            },
        });
        before(technology, 'delete', () => undefined, true);

        // When - it is built again
        const [refused, words] = await said(ask('dev', asked));

        // Then - the guest that stays is said by its name
        expect([refused, words.includes(`dev: ${devGuest}`)]).toStrictEqual([
            cancelledLeft.code,
            true,
        ]);
    });

    test('a cancel after which the guests cannot be read never says that nothing is left', async () => {
        // Given - macos held, and a person who cancels in the fetch, after which no guest can be listed
        const { ask, technology } = await held('macos');
        const [asked, cancel] = cancellable();
        before(
            technology,
            'fetch',
            () => {
                cancel();
                Object.assign(technology, {
                    guests: async () => await Promise.reject(new Error('no list')),
                });
            },
            true,
        );

        // When - it is asked for again
        const refused = await code(ask('macos', asked));

        // Then - it says so
        expect(refused).toBe(cancelledLeft.code);
    });

    test('a first build cancelled leaves nothing under its name', async () => {
        // Given - no image, and a person who cancels in the fetch of its source
        const technology = new Technology({ name: 'neighbor' });
        const shelf = inProcess();
        const { ask, built } = engine(technology, shelf);
        const [asked, cancel] = cancellable();
        before(technology, 'fetch', cancel);

        // When - dev is built
        const refused = await code(ask('dev', asked));

        // Then - there is no guest and no record of it
        expect([
            refused,
            await listed(technology),
            await shelf.all(context),
            [...built.made.keys()],
        ]).toStrictEqual([cancelled.code, ['neighbor'], [], []]);
    });

    test('one cancelled before it began asks nothing', async () => {
        // Given - macos held, and a call already cancelled
        const { ask, technology } = await held('macos');
        const acts = technology.asked().length;
        const [asked, cancel] = cancellable();
        cancel();

        // When - it is asked for again
        const refused = await code(ask('macos', asked));

        // Then - nothing was fetched
        expect([refused, technology.asked().length]).toStrictEqual([cancelled.code, acts]);
    });

    test('a bare update cancelled says the ones updated, the one that is not and the ones never tried', async () => {
        // Given - macos and macos-xcode held at another digest
        const technology = new Technology();
        const shelf = inProcess();
        const i = images(technology, shelf);
        for (const name of ['macos', 'macos-xcode']) {
            await fake(technology).fetch(context, name, older);
            const guest = await technology.identity(context, name);
            plant(shelf, { fetched: fetchedAt, guest, name, source: older });
        }
        const [asked, cancel] = cancellable();
        before(technology, 'fetch', cancel, true);

        // When - every image is updated, and a person cancels in the first
        const [refused, words] = await said(i.update(asked, { image: '' }));

        // Then - the second was never tried
        expect(refused).toBe(cancelled.code);
        expect(words).toContain('macos not updated, macos-xcode not tried');
    });

    test('a build of several files cancelled names the ones built', async () => {
        // Given - three files, and a person who cancels in the second
        const technology = new Technology();
        const files = new Map(
            ['dev', 'lab', 'web'].map((name) => [`machines/${name}.yaml`, from(base)]),
        );
        const [i] = builder(technology, inProcess(), files);
        const [asked, cancel] = cancellable();
        const fetch = technology.fetch.bind(technology);
        technology.fetch = async (...args) => {
            if (args[1].endsWith('lab')) {
                cancel();
                throw new Error('cut');
            }
            return await fetch(...args);
        };

        // When - the three are built by name
        const [refused, words] = await said(
            i.build(asked, { machinefile: [...files.keys()].join(' ') }),
        );

        // Then - the first stays built
        expect(refused).toBe(cancelled.code);
        expect(words).toContain('dev built, lab not built, web not tried');
    });
});
