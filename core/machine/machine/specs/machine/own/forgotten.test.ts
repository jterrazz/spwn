import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { code, keep, owned } from '../__setup__/owned.ts';

const context = background();

describe('forgotten', () => {
    test('a machine deleted has its creation forgotten once it is gone, and a failure to forget is a warning, never a failed delete', async () => {
        // Given - dev and lab made, a forgetting that refuses lab's creation, and the warnings told
        const technology = new Technology({ name: 'dev' }, { name: 'lab' });
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux');
        keep(shelf, 'lab', 'linux');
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
});
