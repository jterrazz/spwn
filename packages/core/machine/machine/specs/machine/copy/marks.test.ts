import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Marks } from '../../../internal/application/marks.ts';
import type { Marked } from '../../../internal/application/marks.ts';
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
    return { held, marks: () => new Marks(copiesOn(shelf, clock)), shelf };
}

describe('marks', () => {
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
        const said = await new Marks(failing)
            .marking(context, 'build', async () => {
                begun = true;
                await Promise.resolve();
            })
            .catch(String);

        // Then - it is refused before it began
        expect([begun, said]).toStrictEqual([false, 'Error: the disk is full']);
    });

    test('the last hundred copies that ended without a word are kept, and no more', async () => {
        // Given - more than a hundred of them
        const { held, marks } = await memory();
        const engine = marks();
        for (let copy = 0; copy < 103; copy += 1) {
            await engine.marking(context, 'build', async () => {
                await Promise.resolve();
            });
        }

        // When - the memory is read
        const kept = await held();

        // Then - it is bounded
        expect(kept.length).toBeLessThanOrEqual(101);
    });
});
