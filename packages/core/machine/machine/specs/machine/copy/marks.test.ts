import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { numbers } from '../../../__tests__/machine/marking.ts';
import { Marks } from '../../../internal/application/marks.ts';
import type { Marked } from '../../../internal/application/marks.ts';
import { unkept } from '../../../internal/infrastructure/memory/copies.ts';
import { copies, copiesOn } from '../../../internal/infrastructure/own/copies.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

const clock = (): Date => new Date('2026-12-24T09:00:00Z');

// value: the memory of an engine that made `build` and `lab`.
async function memory() {
    const shelf = inProcess();
    for (const id of ['build', 'lab']) {
        const made = '2026-12-01T10:00:00Z';
        const record = written({ id, image: 'ubuntu', made, name: id, system: 'linux' });
        await shelf.put(context, store.name, id, record);
    }
    const held = async (): Promise<readonly string[]> => {
        const rows = await shelf.list(context, copies.name);
        return rows.map(({ key }) => key);
    };
    const draw = numbers();
    return { held, marks: () => new Marks(copiesOn(shelf, clock), draw), shelf };
}

const markOf = async (engine: Marks) =>
    await engine.marking(context, 'build', async ({ id }) => await Promise.resolve(id));

describe('marks', () => {
    test('only the owning machine forgets a copy and earlier readings keep their paths', async () => {
        // Given - the same copy on a shelf and in an engine with no shelf
        const { shelf } = await memory();
        const id = 'a'.repeat(24);
        const readings = await Promise.all(
            [copiesOn(shelf, clock), unkept()].map(async (book) => {
                await book.add(context, 'build', id, 'inbox');

                // When - another machine tries to forget it before its owner does
                const first = await book.of(context, 'build');
                await book.drop(context, 'lab', id);
                const second = await book.of(context, 'build');
                await book.drop(context, 'build', id);
                const last = await book.of(context, 'build');

                return [first.at.get(id), second.here, last.here, last.at.has(id)];
            }),
        );
        // Then - only the final reading loses the copy in either store
        expect(readings).toStrictEqual([
            ['inbox', [id], [], false],
            ['inbox', [id], [], false],
        ]);
    });

    test('a restarted engine names its own copies from the supplied stream', async () => {
        // Given - the same shelf, and the next bytes drawn for each run and each copy
        const { shelf } = await memory();
        let draw = 0;
        const random = (count: number) => new Uint8Array(count).fill(++draw);
        const start = () => new Marks(copiesOn(shelf, clock), random);

        // When - two copies end and the next one starts in another engine
        const first = start();
        const ids = [await markOf(first), await markOf(first), await markOf(start())];

        // Then - only the first two copies share a run, and all three names can be replayed
        expect(ids).toStrictEqual([
            '010101010101020202020202',
            '010101010101030303030303',
            '040404040404050505050505',
        ]);
    });

    test('a copy is written down before it lays anything, under the creation of its machine, and forgotten once it left nothing', async () => {
        // Given - the memory of an engine
        const { held, marks } = await memory();

        // When - a copy begins, and says that it left nothing
        const [id, during, after] = await marks().marking(context, 'build', async (mark) => {
            const kept = await held();
            await mark.gone(context);
            return [mark.id, kept, await held()];
        });

        // Then - its id was there as it began, and no more after
        expect(id).toMatch(/^[0-9a-f]{24}$/u);
        expect([during, after]).toStrictEqual([[`build@20261201T100000Z/${id}`], []]);
    });

    test('a copy that ended without a word is told to the next one of its machine, by an engine started again too, and as of another to the others', async () => {
        // Given - a copy that ended with no word of what it left, and one still at work
        const { marks } = await memory();
        const first = marks();
        const cut = await first.marking(
            context,
            'build',
            async ({ id }) => await Promise.resolve(id),
        );
        const seen = async (each: Marks, machine: string): Promise<Marked> =>
            await each.marking(context, machine, async (mark) => {
                await mark.gone(context);
                return mark;
            });

        // When - others begin beside the one at work, then in an engine started again
        const [beside, elsewhere] = await first.marking(context, 'build', async (mark) => {
            const both = [await seen(first, 'build'), await seen(first, 'lab')];
            await mark.gone(context);
            return both;
        });
        const again = await seen(marks(), 'build');

        // Then - each is told the one that ended, and never the one at work
        expect([beside, elsewhere, again].map((mark) => [mark?.ended, mark?.others])).toStrictEqual(
            [
                [[cut], []],
                [[], [cut]],
                [[cut], []],
            ],
        );
    });

    test('a copy that ended without a word is still told once a reset emptied what was written down, as one no longer swept', async () => {
        // Given - a copy that ended with no word of what it left, then a reset of what is written down
        const { held, marks, shelf } = await memory();
        const engine = marks();
        const cut = await engine.marking(
            context,
            'build',
            async ({ id }) => await Promise.resolve(id),
        );
        for (const key of await held()) {
            await shelf.delete(context, copies.name, key);
        }

        // When - the next copy begins in the same engine
        const [ended, others] = await engine.marking(
            context,
            'build',
            async (mark) => await Promise.resolve([mark.ended, mark.others]),
        );

        // Then - it is told as one to leave where it is, and to say
        expect([ended, others]).toStrictEqual([[], [cut]]);
    });

    test('a copy that cannot be written down is not begun', async () => {
        // Given - a memory that keeps nothing
        const { shelf } = await memory();
        const failing = {
            ...copiesOn(shelf, clock),
            add: async () => await Promise.reject(new Error('the disk is full')),
        };
        let begun = false;

        // When - a copy is asked
        const said = await new Marks(failing, numbers())
            .marking(context, 'build', async () => {
                begun = true;
                await Promise.resolve();
            })
            .catch(String);

        // Then - it is refused before it began
        expect([begun, said]).toStrictEqual([false, 'Error: the disk is full']);
    });

    test('the last hundred copies that ended without a word are kept, and no more', async () => {
        // Given - 103 interrupted copies whose IDs run in reverse chronological order
        const { marks, shelf } = await memory();
        let began = clock().getTime() - 103_000;
        const book = copiesOn(shelf, () => new Date(began));
        const ids = Array.from({ length: 103 }, (_, index) =>
            (103 - index).toString(16).padStart(24, '0'),
        );
        for (const id of ids) {
            await book.add(context, 'build', id, undefined);
            began += 1000;
        }

        // When - the next copy reads the interrupted work and leaves nothing of its own
        const ended = await marks().marking(context, 'build', async (mark) => {
            await mark.gone(context);
            return mark.ended;
        });
        const retained = await book.of(context, 'build');

        // Then - only the three oldest are absent, both from the work list and from storage
        const latest = ids.slice(3);
        expect(ended).toStrictEqual(latest);
        expect(retained.here).toStrictEqual(latest);
    });
});
