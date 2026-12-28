import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { stalled } from '../../../../hypervisor/contract/modes.ts';
import { before, cancellable, said } from '../../../__tests__/image/build/cancelling.ts';
import { held, listed, names } from '../../../__tests__/image/replaced.ts';
import { cancelled, cancelledLeft } from '../../../contract/cancelled.ts';

const context = background();

type Engine = Awaited<ReturnType<typeof held>>;

// value: a person who cancels in the last write of the copy, which is whole from then on.
function atLast({ shelf }: Engine, name: string, cancel: () => void): void {
    const amend = shelf.amend.bind(shelf);
    shelf.amend = async (...args) => {
        await amend(...args);
        const [asked, store, key] = args;
        const [document] = await shelf.get(asked, store, key);
        const whole = /"fetched":"[^"]/u.test(new TextDecoder().decode(document));
        if (key === `next-${name}` && whole) {
            cancel();
        }
    };
}

// value: whether the end of the call reached a context, none when it is no context.
function ended(given: unknown): boolean | undefined {
    const signal =
        typeof given === 'object' && given !== null && 'signal' in given ? given.signal : undefined;
    return signal instanceof AbortSignal ? signal.aborted : undefined;
}

// value: whether the end of the call reached each of those acts of the technology, read as the act runs.
function endings(
    technology: Technology,
    act: 'delete' | 'rename',
    first: () => void,
): (boolean | undefined)[] {
    const reached: (boolean | undefined)[] = [];
    const real: unknown = technology[act].bind(technology);
    Object.assign(technology, {
        [act]: async (...args: unknown[]): Promise<unknown> => {
            first();
            reached.push(ended(args[0]));
            const done: unknown =
                typeof real === 'function'
                    ? await Reflect.apply(real, technology, args)
                    : undefined;
            return done;
        },
    });
    return reached;
}

describe('undone', () => {
    test.each(names)(
        '%s cancelled in the last write of its copy is never swapped',
        async (name) => {
            // Given - the image held, and a person who cancels once its copy is whole
            const one = await held(name);
            const [asked, cancel] = cancellable();
            atLast(one, name, cancel);
            const reached = endings(one.technology, 'delete', () => undefined);

            // When - it is asked for again
            const [refused] = await said(one.ask(name, asked));

            // Then - the copy is gone, by a call the cancel did not end, and the image is as it was
            expect([
                refused,
                reached.at(-1),
                await one.technology.identity(context, name),
                await listed(one.technology),
                one.technology.asked().some((act) => act.startsWith('rename')),
                await one.shelf.all(context),
            ]).toStrictEqual([
                cancelled.code,
                false,
                one.guest,
                ['neighbor', name].toSorted(),
                false,
                one.before,
            ]);
        },
    );

    test.each(names)('the swap of %s is not ended by the cancel that comes in it', async (name) => {
        // Given - the image held, and a person who cancels as the copy takes its name
        const { ask, technology } = await held(name);
        const [asked, cancel] = cancellable();
        const reached = endings(technology, 'rename', cancel);

        // When - it is asked for again
        const [refused] = await said(ask(name, asked));

        // Then - its rename was never told to end
        expect([refused, reached]).toStrictEqual(['', [false]]);
    });

    test('a build asked again after a cancelled one is made, and nothing of the first is left', async () => {
        // Given - dev held, and a build of it cancelled once its copy is whole
        const one = await held('dev');
        const [asked, cancel] = cancellable();
        atLast(one, 'dev', cancel);
        const [first] = await said(one.ask('dev', asked));

        // When - it is built again
        const [second] = await said(one.ask('dev'));

        // Then - the second one took the name, alone
        const now = await one.technology.identity(context, 'dev');
        expect([first, second, now === one.guest, await listed(one.technology)]).toStrictEqual([
            cancelled.code,
            '',
            false,
            ['dev', 'neighbor'],
        ]);
        expect([await one.left(), [...one.built.made.keys()]]).toStrictEqual([[], []]);
    });

    test('a delete that reaches its bound names the guest that may remain', async () => {
        // Given - macos held, a person who cancels once its copy is whole, and a delete that is ended in its time
        const one = await held('macos');
        const [asked, cancel] = cancellable();
        atLast(one, 'macos', cancel);
        one.technology.delete = async () => {
            await Promise.reject(stalled.of('next-macos'));
        };

        // When - it is asked for again
        const [refused, words] = await said(one.ask('macos', asked));

        // Then - the guest is named, with what removes it
        expect(refused).toBe(cancelledLeft.code);
        expect(words).toContain('macos: next-macos');
        expect(cancelledLeft.repair).toContain('images delete <guest> --confirm <guest>');
    });

    test('a list that reaches its bound names each guest that may remain', async () => {
        // Given - dev held, a person who cancels in the fetch, and a list that is ended in its time from then on
        const { ask, technology } = await held('dev');
        const [asked, cancel] = cancellable();
        before(
            technology,
            'fetch',
            () => {
                cancel();
                technology.guests = async () => await Promise.reject(stalled.of('list'));
            },
            true,
        );

        // When - it is built again
        const [refused, words] = await said(ask('dev', asked));

        // Then - nothing is claimed of them
        expect(refused).toBe(cancelledLeft.code);
        expect(words).toContain('whether a new dev, next-dev or build-dev is still there');
    });

    test('a record that could not be removed is named, and goes when the image is asked again', async () => {
        // Given - macos held, a person who cancels once its copy is whole, and records that cannot be deleted
        const one = await held('macos');
        const [asked, cancel] = cancellable();
        atLast(one, 'macos', cancel);
        const remove = one.shelf.delete.bind(one.shelf);
        one.shelf.delete = async () => {
            await Promise.reject(new Error('the shelf is full'));
        };

        // When - it is asked for again, then once more with a shelf that deletes
        const [refused, words] = await said(one.ask('macos', asked));
        one.shelf.delete = remove;
        const [again] = await said(one.ask('macos'));

        // Then - it is never said that nothing is left, and the second ask leaves no such record
        expect(refused).toBe(cancelledLeft.code);
        expect(words).toContain('macos: the record of next-macos');
        const kept = await one.shelf.all(context);
        expect([again, kept.map((row) => row.key)]).toStrictEqual(['', ['macos']]);
    });
});
