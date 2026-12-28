import { given, named, typed as typedAs } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { shownAs } from '../../../../../kernel/confirmation/known.ts';
import { held as failure } from '../../../../../kernel/failure/failure.ts';
import {
    base,
    bookOn,
    devFile,
    devGuest,
    older,
    pinned,
    plant,
    plantAt,
} from '../../../__tests__/image/images.ts';
import { answering, fetchedAt, held, listed, names } from '../../../__tests__/image/replaced.ts';

const context = background();
const unread = async () => await Promise.reject(new Error('unread'));

// value: what a record says of the guest under its name, and what the engine may then do with that guest.
const cases = ['unrecorded', 'foreign', 'other', 'unkept', 'unread', 'same'] as const;
type Case = (typeof cases)[number];

const strange: ReadonlySet<Case> = new Set(['unrecorded', 'foreign', 'other']);
const doubtful: ReadonlySet<Case> = new Set(['unkept', 'unread']);

// value: how a call ended: nothing, or its code.
async function ended(asked: Promise<unknown>): Promise<string> {
    const error = await asked.then(() => undefined).catch(failure);
    return error?.mode.code ?? '';
}

// value: the mark a refusal asks by.
async function shownBy(asked: Promise<unknown>): Promise<string> {
    const error = await asked.then(() => undefined).catch(failure);
    return error?.seen ?? '';
}

function refusedFor(what: Case, occupied = 'image.occupied'): string {
    if (strange.has(what)) {
        return occupied;
    }
    return doubtful.has(what) ? 'image.unproved' : '';
}

// value: an image held at an older digest whose guest is in that case.
async function ground(name: string, what: Case) {
    const on = await held(name);
    const recipe = name === 'dev' ? { machinefile: devFile, system: 'macos' as const } : {};
    const record = { fetched: fetchedAt, name, source: older, ...recipe };
    if (what === 'unrecorded') {
        await bookOn(on.shelf).delete(context, name);
    } else if (what === 'foreign') {
        plant(on.shelf, { ...record, foreign: true });
    } else if (what === 'other') {
        plant(on.shelf, { ...record, guest: 'another' });
    } else if (what === 'unkept') {
        plant(on.shelf, record);
    }
    if (what === 'unread') {
        on.technology.identity = unread;
    }
    const ask = async (asked: Context): Promise<unknown> =>
        await (name === 'macos'
            ? on.images.update(asked, { image: name })
            : on.images.build(asked, { machinefile: devFile }));
    const replace = async (word: string) =>
        await (word === '' ? ask(context) : answering(word, ask));
    const remove = async (image: string, word = '') => {
        const act = async (asked: Context) => await on.images.delete(asked, { image });
        return await (word === '' ? act(context) : answering(word, act));
    };
    return { ...on, ask, remove, replace };
}

// invariant: a guest leaves only when its identity proves Spwn made it, or, when nothing can tell, once a person typed
// its name for that very doubt. A guest known not to be Spwn's stays whatever is typed.
describe('guests', () => {
    test.each(cases)('images delete of macos whose guest is %s', async (what) => {
        // Given - macos in that case
        const { remove, shelf, technology } = await ground('macos', what);
        const before = await shelf.all(context);

        // When - it is deleted with nothing typed for the doubt, with another name typed, then with its own
        const bare = await ended(remove('macos'));
        const wrong = await ended(remove('macos', 'dev'));
        const stays = await listed(technology);
        const kept = await shelf.all(context);
        const typed = await ended(remove('macos', 'macos'));

        // Then - only the proved guest goes at once, and only the doubtful one goes once its name is typed
        const refused = refusedFor(what);
        const goes = what === 'same';
        expect([
            bare,
            goes ? refused : wrong,
            stays,
            goes || typed,
            await listed(technology),
        ]).toStrictEqual([
            refused,
            refused,
            goes ? ['neighbor'] : ['macos', 'neighbor'],
            goes || (strange.has(what) ? refused : ''),
            strange.has(what) ? ['macos', 'neighbor'] : ['neighbor'],
        ]);
        expect(goes || kept).toStrictEqual(goes || before);
    });

    test.each(names.flatMap((name) => cases.map((what) => [name, what] as const)))(
        'the replacement of %s whose guest is %s',
        async (name, what) => {
            // Given - an older image in that case, and a hand that reads its guest
            const { replace, technology } = await ground(name, what);
            const acts = technology.asked().length;

            // When - it is asked for with nothing typed, then with its name
            const bare = await ended(replace(''));
            const untouched = technology.asked().length === acts;
            const typed = await ended(replace(name));

            // Then - a doubtful guest waits for the name, and a stranger's stays whatever is typed
            const refused = refusedFor(
                what,
                name === 'dev' && what === 'unrecorded' ? 'image.name-held' : 'image.occupied',
            );
            const never = strange.has(what) || what === 'unread';
            expect([bare, untouched, typed]).toStrictEqual([
                refused,
                what !== 'same',
                never ? refused : '',
            ]);
        },
    );

    test.each(['other', 'unkept', 'same'] as const)(
        'a build guest that is %s, with its image then by its own name',
        async (what) => {
            // Given - dev whole, and a guest under build-dev in that case
            const { built, remove, technology } = await ground('dev', 'same');
            await technology.create(context, devGuest, 'neighbor');
            built.made.set(devGuest, base);
            if (what !== 'unkept') {
                const now = await technology.identity(context, devGuest);
                built.proved.set(devGuest, what === 'same' ? now : 'another');
            }

            // When - dev is deleted, then deleted again, then that guest by its name, bare and with the doubt answered
            const image = await ended(remove('dev'));
            const after = await listed(technology);
            const again = await ended(remove('dev'));
            const bare = await ended(remove(devGuest));
            const typed = await ended(remove(devGuest, devGuest));

            // Then - it went with dev only when it was proved
            const gone = what === 'same';
            const refused = gone ? 'image.no-image' : refusedFor(what);
            expect([image, after, again, bare, typed, await listed(technology)]).toStrictEqual([
                '',
                gone ? ['neighbor'] : [devGuest, 'neighbor'],
                gone ? 'image.no-image' : 'image.build-left',
                refused,
                what === 'unkept' ? '' : refused,
                what === 'other' ? [devGuest, 'neighbor'] : ['neighbor'],
            ]);
        },
    );

    test.each(cases)('a copy asked by its own name, whose guest is %s', async (what) => {
        // Given - macos whole, and a guest under next-macos in that case
        const { remove, shelf, technology } = await ground('macos', 'same');
        await technology.fetch(context, 'next-macos', pinned);
        const copy = await technology.identity(context, 'next-macos');
        const guests: Readonly<Partial<Record<Case, string>>> = {
            other: 'another',
            same: copy,
            unread: copy,
        };
        const guest = guests[what];
        if (what !== 'unrecorded') {
            plantAt(shelf, 'next-macos', {
                fetched: fetchedAt,
                name: 'macos',
                source: pinned,
                ...(guest === undefined ? {} : { guest }),
                ...(what === 'foreign' ? { foreign: true } : {}),
            });
        }
        if (what === 'unread') {
            technology.identity = unread;
        }

        // When - it is deleted bare, then with the doubt answered
        const bare = await ended(remove('next-macos'));
        const typed = what === 'same' ? '' : await ended(remove('next-macos', 'next-macos'));

        // Then - macos stays, and a stranger's guest does too
        const stands = strange.has(what);
        expect([bare, typed, await listed(technology)]).toStrictEqual([
            refusedFor(what),
            stands ? refusedFor(what) : '',
            stands ? ['macos', 'neighbor', 'next-macos'] : ['macos', 'neighbor'],
        ]);
    });

    test.each(['foreign', 'other', 'unkept'] as const)(
        'a whole copy never takes the name of a guest that is %s with nothing typed',
        async (what) => {
            // Given - a whole copy an earlier engine left, beside macos in that case
            const { opens, replace, shelf, technology } = await ground('macos', what);
            await technology.fetch(context, 'next-macos', pinned);
            const guest = await technology.identity(context, 'next-macos');
            plantAt(shelf, 'next-macos', {
                fetched: fetchedAt,
                guest,
                name: 'macos',
                source: pinned,
            });
            const acts = technology.asked().length;

            // When - an engine opens, then macos is asked for
            await opens();
            const bare = await ended(replace(''));

            // Then - both guests stand
            expect([bare === '', technology.asked().length === acts]).toStrictEqual([false, true]);
        },
    );

    test.each(cases)('the night, with macos whose guest is %s', async (what) => {
        // Given - macos in that case, used by nothing
        const { night, technology } = await ground('macos', what);

        // When - the night frees the disks it may
        const offered = await night();

        // Then - only the proved guest was ever offered, and went
        const goes = what === 'same';
        expect([offered, await listed(technology)]).toStrictEqual([
            goes ? ['macos'] : [],
            goes ? ['neighbor'] : ['macos', 'neighbor'],
        ]);
    });

    test.each(cases)(
        'the row of an image whose guest is %s says a doubt, and only a doubt',
        async (what) => {
            // Given - macos in that case
            const { images } = await ground('macos', what);

            // When - it is listed and shown
            const { images: rows } = await images.list(context, {});
            const row = rows.find((one) => one.name === 'macos');
            const one = await images.show(context, { image: 'macos' });

            // Then - the field and its mark are there for the two doubts alone
            const doubt = doubtful.has(what) ? what : '';
            expect([row?.unproved ?? '', one.unproved ?? '']).toStrictEqual([doubt, doubt]);
            expect([row?.doubt !== undefined, one.doubt]).toStrictEqual([doubt !== '', row?.doubt]);
        },
    );

    test.each(names)('the mark the row of %s shows is the one its question takes', async (name) => {
        // Given - a doubtful image, read by its row, by itself, then asked about by a delete and a replacement
        const { ask, images, technology } = await ground(name, 'unkept');
        const { images: rows } = await images.list(context, {});
        const row = rows.find((one) => one.name === name)?.doubt ?? '';
        const one = await images.show(context, { image: name });
        const remove = async (on: Context) => await images.delete(on, { image: name });
        const asked = [await shownBy(remove(context)), await shownBy(ask(context))];

        // When - its name is typed once with that mark
        const word = typedAs(shownAs(context, row), name);
        const said = await ended(remove(word));

        // Then - all four are the same mark, and the image goes in one call
        expect([one.doubt, ...asked]).toStrictEqual([row, row, row]);
        expect([row === '', said, await listed(technology)]).toStrictEqual([
            false,
            '',
            ['neighbor'],
        ]);
    });

    test.each(names)('a call for %s that nobody attends never answers a doubt', async (name) => {
        // Given - an image nothing can prove, and the words a script or a paired device sends with nobody there
        const { ask, images, technology } = await ground(name, 'unkept');
        const remove = async (on: Context) => await images.delete(on, { image: name });
        const doubt = await shownBy(remove(context));
        const words = [
            context,
            given(context),
            named(given(context), name),
            typedAs(context, name),
            shownAs(given(context), doubt),
        ];

        // When - each is sent with a replacement and with a delete
        const before = await listed(technology);
        const codes = [];
        for (const on of words) {
            codes.push(await ended(ask(on)), await ended(remove(on)));
        }

        // Then - every one is refused with the question, and the guest stands
        expect(codes).toStrictEqual([...words, ...words].map(() => 'image.unproved'));
        expect([doubt !== '', await listed(technology)]).toStrictEqual([true, before]);
    });

    test.each(names)('a word for %s counts for the guest it was shown alone', async (name) => {
        // Given - a doubtful guest shown to a person, and the mark another doubtful image was shown by
        const { ask, images, technology } = await ground(name, 'unkept');
        const other = await ground(name === 'dev' ? 'macos' : 'dev', 'unkept');
        const seen = await shownBy(ask(context));
        const elsewhere = await shownBy(other.ask(context));
        const answer = async (mark: string, act: (asked: Context) => Promise<unknown>) => {
            const word = typedAs(shownAs(context, mark), name);
            return await ended(act(word));
        };
        const remove = async (asked: Context) => await images.delete(asked, { image: name });

        // When - its name comes with no mark, with the other's, then with its own once it was swapped
        const acts = technology.asked().length;
        const said = [
            await answer('', ask),
            await answer(elsewhere, ask),
            await answer(elsewhere, remove),
        ];
        const untouched = technology.asked().length === acts;
        await technology.delete(context, name);
        await technology.create(context, name, 'neighbor');
        const byHand = await technology.identity(context, name);
        said.push(await answer(seen, ask), await answer(seen, remove));

        // Then - each is asked again, and the guest there now stands
        expect([said, untouched, await technology.identity(context, name)]).toStrictEqual([
            Array.from({ length: 5 }, () => 'image.unproved'),
            true,
            byHand,
        ]);
    });

    test('an image proved once its name is typed is asked about again', async () => {
        // Given - macos shown to a person while its identity could not be read
        const { images, technology } = await ground('macos', 'same');
        const read = technology.identity.bind(technology);
        technology.identity = unread;
        const seen = await shownBy(images.delete(context, { image: 'macos' }));
        technology.identity = read;

        // When - its name is typed for the doubt
        const word = typedAs(shownAs(context, seen), 'macos');
        const said = await ended(images.delete(word, { image: 'macos' }));

        // Then - nothing went on an answer to another question
        expect([seen === '', said, await listed(technology)]).toStrictEqual([
            false,
            'confirmation.changed',
            ['macos', 'neighbor'],
        ]);
    });
});
