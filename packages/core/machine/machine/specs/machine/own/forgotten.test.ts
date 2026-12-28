import { phasedOn } from '../../../../../kernel/call/phased.ts';
import type { Phases } from '../../../../../kernel/call/phased.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { code, keepOwn, owned } from '../../../__tests__/machine/owned.ts';
import { noImage } from '../../../contract/modes.ts';

const context = background();

describe('forgotten', () => {
    test('a machine deleted has its creation forgotten once it is gone, and a failure to forget is a warning, never a failed delete', async () => {
        // Given - dev and lab made, a forgetting that refuses lab's creation, and the warnings told
        const technology = new Technology(
            { identity: 'dev-guest', name: 'dev' },
            { identity: 'lab-guest', name: 'lab' },
        );
        const shelf = inProcess();
        keepOwn(shelf, 'dev', 'dev-guest');
        keepOwn(shelf, 'lab', 'lab-guest');
        const host = owned(technology, shelf);
        const asked: string[] = [];
        const told: string[] = [];
        host.forget = {
            forget: async (_context, creation) => {
                asked.push(creation);
                if (creation.startsWith('lab@')) {
                    throw new Error('the data folder is not writable');
                }
                await Promise.resolve();
            },
            warn: (title, body) => {
                told.push(`${title}: ${body}`);
            },
        };

        // When - dev is deleted, then lab
        const devDeleted = await code(host.delete(context, 'dev'));
        const labDeleted = await code(host.delete(context, 'lab'));
        const made = [await host.made(context, 'dev'), await host.made(context, 'lab')];

        // Then - both were deleted, each creation asked once its record went, and lab's failure is told as a warning
        expect([devDeleted, labDeleted, asked, made, told]).toStrictEqual([
            '',
            '',
            ['dev@20261130T090000Z', 'lab@20261130T090000Z'],
            [false, false],
            [
                'lab deleted, some of its records kept: what Spwn kept about it could not all be forgotten: the data folder is not writable',
            ],
        ]);
    });

    test('a build guest unmarked has its creation forgotten once its record is gone', async () => {
        // Given - the build guest build-dev marked, and the creations asked
        const technology = new Technology({ name: 'base' });
        const shelf = inProcess();
        const host = owned(technology, shelf);
        const asked: string[] = [];
        host.forget = { forget: remembering(asked, host) };
        await host.mark(context, 'build-dev', 'base');

        // When - it is unmarked
        await host.unmark(context, 'build-dev');

        // Then - its record went before its creation was asked
        expect([asked, await host.made(context, 'build-dev')]).toStrictEqual([
            ['build-dev@20261130T090000Z gone'],
            false,
        ]);
    });

    test('a make that fails has the creation its claim wrote forgotten once its record is taken back', async () => {
        // Given - an image absent from this Mac whose fetch fails, and the creations asked
        const technology = new Technology({ name: 'base' });
        const host = owned(technology, inProcess());
        const asked: string[] = [];
        host.forget = { forget: remembering(asked, host) };
        const phases: Phases = {
            claimed: async (work) => await work(),
            fetched: async () => await Promise.resolve(new Error('the registry did not answer')),
            made: async (_guests, work) => await work(async (part) => await part()),
            token: 'op-1',
            undone: async (work) => await work(),
        };

        // When - dev is made from the absent sequoia
        const said = await code(
            host.create(phasedOn(context, phases), {
                ephemeral: false,
                id: 'dev',
                image: 'sequoia',
                mounts: [],
                name: 'dev',
                network: 'nat',
                size: { cpus: 0, disk: 0, memory: 0 },
            }),
        );

        // Then - the make failed, its record went, then its creation was asked
        expect([said, asked]).toStrictEqual([noImage.code, ['dev@20261130T090000Z gone']]);
    });
});

// value: a forgetting that writes down each creation asked, and whether its machine's record was gone by then.
function remembering(
    asked: string[],
    host: ReturnType<typeof owned>,
): (at: Context, creation: string) => Promise<void> {
    return async (at, creation) => {
        const id = creation.slice(0, creation.indexOf('@'));
        const [kept] = await host.book.get(at, id);
        asked.push(`${creation} ${kept === undefined ? 'gone' : 'kept'}`);
    };
}
