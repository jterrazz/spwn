import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import {
    bookOn,
    code,
    devFile,
    older,
    pinned,
    plant,
    plantAt,
} from '../../../__tests__/image/images.ts';
import {
    answering,
    engine,
    fetchedAt,
    held,
    listed,
    names,
} from '../../../__tests__/image/replaced.ts';

const context = background();

// value: a copy that is whole beside the image, whose engine died before the swap.
async function copied(name: string) {
    const on = await held(name);
    const next = `next-${name}`;
    await on.technology.fetch(context, next, pinned);
    const guest = await on.technology.identity(context, next);
    const recipe = name === 'dev' ? { machinefile: devFile, system: 'macos' as const } : {};
    plantAt(on.shelf, next, { fetched: fetchedAt, guest, name, source: pinned, ...recipe });
    return { ...on, copy: guest, next };
}

// value: the reads of the identity of one guest answered by `said` instead, until the returned act gives them back.
function misread(technology: Technology, name: string, said: () => Promise<string>): () => void {
    const identity = technology.identity.bind(technology);
    technology.identity = async (asked, guest) =>
        await (guest === name ? said() : identity(asked, guest));
    return () => {
        technology.identity = identity;
    };
}

const unread = async (): Promise<string> => await Promise.reject(new Error('unread'));

// invariant: only a guest proved to be the one Spwn made is ever removed without its name typed.
describe('proved', () => {
    test.each(names)(
        'before a person is asked the name of %s, its delete says what it doubts and removes nothing',
        async (name) => {
            // Given - an image Spwn made, and the same one with no identity kept
            const [sure, doubtful] = [await held(name), await held(name)];
            const recipe = name === 'dev' ? { machinefile: devFile } : {};
            plant(doubtful.shelf, { fetched: fetchedAt, name, source: older, ...recipe });

            // When - each is judged, then the doubtful one with its name typed for the doubt
            const said = [
                await code(sure.images.judged(context, { image: name })),
                await code(doubtful.images.judged(context, { image: name })),
                await code(
                    answering(name, async (asked) => {
                        await doubtful.images.judged(asked, { image: name });
                    }),
                ),
                await code(doubtful.images.judged(context, { image: 'ghost' })),
            ];

            // Then - only the doubt is refused, and both images stand
            expect(said).toStrictEqual(['', 'image.unproved', '', 'image.no-image']);
            expect([
                await listed(sure.technology),
                await listed(doubtful.technology),
            ]).toStrictEqual([names, names].map(() => [name, 'neighbor'].toSorted()));
        },
    );

    test.each(names.flatMap((name) => [true, false].map((known) => ({ known, name }))))(
        'a guest put under $name after a read saw the image gone is never replaced, its identity kept: $known',
        async ({ known, name }) => {
            // Given - an image whose record says its guest or is older than that, deleted with Tart
            const { ask, images, shelf, technology } = await held(name);
            if (!known) {
                const recipe = name === 'dev' ? { machinefile: devFile } : {};
                plant(shelf, { fetched: fetchedAt, name, source: older, ...recipe });
            }
            await technology.delete(context, name);

            // When - the images are listed, another guest takes the name, then the image is asked for
            await images.list(context, {});
            await technology.create(context, name, 'neighbor');
            const byHand = await technology.identity(context, name);
            const refused = await code(ask(name));

            // Then - that guest stands until its name is typed
            expect([refused, await technology.identity(context, name)]).toStrictEqual([
                'image.occupied',
                byHand,
            ]);
        },
    );

    test.each(names)(
        'a whole copy of %s whose identity is unread once waits for the next request',
        async (name) => {
            // Given - a copy ready to take the name, and an identity that cannot be read
            const { ask, copy, next, shelf, technology } = await copied(name);
            const back = misread(technology, next, unread);
            const asked = technology.asked().length;

            // When - the image is asked for, then again once the identity is read
            const refused = await code(ask(name));
            const [, recorded] = await bookOn(shelf).get(context, next);
            const waiting = [recorded, technology.asked().length === asked];
            back();
            await ask(name);

            // Then - nothing was removed, and the first copy took the name
            const [kept] = await bookOn(shelf).get(context, name);
            expect([refused, waiting, await listed(technology)]).toStrictEqual([
                'image.build-left',
                [true, true],
                [name, 'neighbor'].toSorted(),
            ]);
            expect(name === 'macos' ? kept?.guest : copy).toBe(copy);
        },
    );

    test.each(names)(
        'a guest that took the place of the copy of %s is named, and stays until its owner removes it',
        async (name) => {
            // Given - a copy deleted with Tart, and another guest under its name
            const { ask, guest, images, next, technology } = await copied(name);
            await technology.delete(context, next);
            await technology.create(context, next, 'neighbor');
            const byHand = await technology.identity(context, next);

            // When - the image is asked for, that guest deleted by its name, then with Tart, and the image asked for again
            const refused = await code(ask(name));
            const stands = [
                await technology.identity(context, next),
                await technology.identity(context, name),
            ];
            const deleted = await code(
                answering(next, async (asked) => await images.delete(asked, { image: next })),
            );
            await technology.delete(context, next);
            const image = await technology.identity(context, name);
            const again = await code(ask(name));

            // Then - it was left until then, and the image never went
            expect([refused, stands, deleted, image, again]).toStrictEqual([
                'image.build-left',
                [byHand, guest],
                'image.occupied',
                guest,
                '',
            ]);
        },
    );

    test('a guest made by hand under the copy of a fixed name stays until its owner removes it', async () => {
        // Given - next-macos made by hand, with no record
        const { ask, images, technology } = await held('macos');
        await technology.create(context, 'next-macos', 'neighbor');

        // When - macos is updated, that guest deleted by its name, then with Tart, and macos updated again
        const said = [
            await code(ask('macos')),
            await code(
                answering(
                    'next-macos',
                    async (asked) => await images.delete(asked, { image: 'next-macos' }),
                ),
            ),
        ];
        await technology.delete(context, 'next-macos');
        said.push(await code(ask('macos')));

        // Then - only its owner's tool removed it
        expect(said).toStrictEqual(['image.build-left', 'image.occupied', '']);
    });

    test.each(names)(
        'a copy of %s never finished is removed only when its guest is proved',
        async (name) => {
            // Given - a copy cut before its guest was made, and a guest made by hand under its name since
            const { ask, images, shelf, technology } = await held(name);
            const next = `next-${name}`;
            plantAt(shelf, next, { fetched: '', name, source: pinned });
            await technology.create(context, next, 'neighbor');

            // When - the image is asked for, then deleted
            const refused = await code(ask(name));
            await images.delete(context, { image: name });
            const { images: said } = await images.list(context, {});
            const row = said.find((one) => one.name === next);

            // Then - that guest stands, still named with its way out
            expect([
                refused,
                await listed(technology),
                row?.repair?.includes(`spwn-next images delete ${next} --confirm ${next}`),
            ]).toStrictEqual(['image.build-left', [next, 'neighbor'].toSorted(), true]);
        },
    );

    test('a copy goes with its image only while it is the guest its record says', async () => {
        // Given - a whole copy, and one replaced by hand
        const ours = await copied('macos');
        const others = await copied('macos');
        await others.technology.delete(context, 'next-macos');
        await others.technology.create(context, 'next-macos', 'neighbor');

        // When - macos is deleted
        await ours.images.delete(context, { image: 'macos' });
        await others.images.delete(context, { image: 'macos' });

        // Then - only the copy Spwn made went
        expect([await listed(ours.technology), await listed(others.technology)]).toStrictEqual([
            ['neighbor'],
            ['neighbor', 'next-macos'],
        ]);
    });

    test('a guest under the image that nothing listed is compared before it is replaced', async () => {
        // Given - macos deleted with Tart and another guest made at once under its name
        const { ask, technology } = await held('macos');
        await technology.delete(context, 'macos');
        await technology.create(context, 'macos', 'neighbor');
        const byHand = await technology.identity(context, 'macos');

        // When - it is updated with no read in between
        const refused = await code(ask('macos'));

        // Then - it stands
        expect([refused, await technology.identity(context, 'macos')]).toStrictEqual([
            'image.occupied',
            byHand,
        ]);
    });

    test.each(['started', 'replaced'])(
        'an image %s while its copy was made is not removed by the swap',
        async (change) => {
            // Given - an image a person changes during the fetch of its copy
            const { ask, guest, technology } = await held('macos');
            const fetch = technology.fetch.bind(technology);
            let there = guest;
            technology.fetch = async (...args) => {
                const made = await fetch(...args);
                if (change === 'started') {
                    await technology.boot(context, 'macos', []);
                } else {
                    await technology.delete(context, 'macos');
                    await technology.create(context, 'macos', 'neighbor');
                    there = await technology.identity(context, 'macos');
                }
                return made;
            };

            // When - it is updated
            const refused = await code(ask('macos'));

            // Then - the guest it became stands
            expect([refused, await technology.identity(context, 'macos')]).toStrictEqual([
                change === 'started' ? 'image.running' : 'image.occupied',
                there,
            ]);
        },
    );

    test('the old image is deleted by its identity, so one swapped at the last moment stands', async () => {
        // Given - another guest that takes the name just before the delete is dispatched
        const { ask, technology } = await held('macos');
        const erase = technology.delete.bind(technology);
        const expected: unknown[] = [];
        technology.delete = async (asked: typeof context, name: string, identity?: string) => {
            expected.push(identity);
            await erase(asked, name);
        };
        const guest = await technology.identity(context, 'macos');

        // When - macos is updated
        await ask('macos');

        // Then - the delete named the guest it was told of
        expect(expected).toStrictEqual([guest]);
    });

    test('an identity unread once leaves no mark on the image', async () => {
        // Given - macos listed while its identity could not be read
        const { ask, before, images, shelf, technology } = await held('macos');
        const back = misread(technology, 'macos', unread);
        await images.list(context, {});
        const refused = await code(ask('macos'));
        const kept = await shelf.all(context);
        back();

        // When - it is updated once the identity is read
        const done = await code(ask('macos'));

        // Then - the refusal in between was for that moment only
        expect([refused, kept, done]).toStrictEqual(['image.unproved', before, '']);
    });

    test('the mark of another guest goes once the guest of the image is back', async () => {
        // Given - macos put aside, and another guest listed under its name
        const { ask, before, images, shelf, technology } = await held('macos');
        await technology.rename(context, 'macos', 'aside');
        await technology.create(context, 'macos', 'neighbor');
        await images.list(context, {});
        const [marked] = await bookOn(shelf).get(context, 'macos');

        // When - it is put back, listed, then updated
        await technology.delete(context, 'macos');
        await technology.rename(context, 'aside', 'macos');
        await images.list(context, {});
        const back = await shelf.all(context);

        // Then - the record is as it was, and the update goes on
        expect([marked?.foreign, back, await code(ask('macos'))]).toStrictEqual([true, before, '']);
    });

    test('a disk the system numbered again holds the same image, and one restored elsewhere is not proved', async () => {
        // Given - a kept identity whose device number changed, and one whose folder and disk did
        const said: string[] = [];
        for (const now of ['mark/9/20/9/21', 'mark/1/70/1/71']) {
            const { ask, shelf, technology } = await held('macos');
            const guest = 'mark/1/20/1/21';
            plant(shelf, { fetched: fetchedAt, guest, name: 'macos', source: older });
            misread(technology, 'macos', async () => await Promise.resolve(now));

            // When - macos is updated
            said.push(await code(ask('macos')));
        }

        // Then - the first is replaced, and the second left whole
        expect(said).toStrictEqual(['', 'image.unproved']);
    });

    test.each(names)(
        'a swap of %s cut after the old image went is said with what finishes it, and finished as an engine opens',
        async (name) => {
            // Given - a rename the hypervisor refuses once the old image is gone
            const { ask, images, opens, shelf, technology } = await held(name);
            const rename = technology.rename.bind(technology);
            technology.rename = async () => {
                await Promise.reject(new Error('refused'));
            };
            const failed = await ask(name)
                .then(() => '')
                .catch(String);
            technology.rename = rename;
            const asked = technology.asked().length;

            // When - the images are listed, then the next engine opens
            const { images: said } = await images.list(context, {});
            const row = said.find((one) => one.name === name);
            await opens();

            // Then - nothing said absent, and the copy took the name with nothing fetched
            const { images: after } = await engine(technology, shelf).images.list(context, {});
            expect([
                failed.includes(`next-${name}`),
                row?.state,
                row?.repair?.includes(name === 'macos' ? 'images update macos' : devFile),
                technology.asked().slice(asked),
                after.find((one) => one.name === name)?.state,
                await listed(technology),
            ]).toStrictEqual([
                true,
                'interrupted',
                true,
                [`rename next-${name} ${name}`],
                'here',
                [name, 'neighbor'].toSorted(),
            ]);
        },
    );

    test('a delete by hand of an unfinished first image is never taken for a copy', async () => {
        // Given - no image at all, and a guest of another name beside an empty memory
        const technology = new Technology({ name: 'next-dev' });
        const { images } = engine(technology, inProcess());

        // When - the guest a person named next-dev is deleted as an image
        const refused = await code(images.delete(context, { image: 'next-dev' }));

        // Then - it is said not to be Spwn's, and it stands
        expect([refused, await listed(technology)]).toStrictEqual(['image.occupied', ['next-dev']]);
    });
});
