import { phasedOn } from '../../../../../kernel/call/phased.ts';
import type { Phases } from '../../../../../kernel/call/phased.ts';
import { stoppingOn } from '../../../../../kernel/call/stopped.ts';
import { program } from '../../../../../kernel/configuration/place.ts';
import { typed } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { FailureError } from '../../../../../kernel/failure/failure.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Made } from '../../../../hypervisor/contract/hypervisor.ts';
import { code, keep, owned } from '../../../__tests__/machine/owned.ts';
import { over } from '../../../composition.ts';
import { remove } from '../../../contract/machines.ts';
import { noImage, noMachine } from '../../../contract/modes.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

const ordered = (id: string, image: string): Order => ({
    ephemeral: false,
    id,
    image,
    mounts: [],
    name: id,
    network: 'nat',
    size: { cpus: 0, disk: 0, memory: 0 },
});

// value: phases that run each work as it comes under a token of the proof's, with the fetch handed.
function phasesOf(token: string, fetched: Phases['fetched']): Phases {
    return {
        claimed: async (work) => await work(),
        fetched,
        made: async (_guests, work) => await work(async (part) => await part()),
        token,
        undone: async (work) => await work(),
    };
}

// value: a fetch that ran and failed in nothing.
async function nothingFetched(): Promise<unknown> {
    return await Promise.resolve<unknown>(undefined);
}

// value: a technology on which another make writes its record over a guest's id while that guest is made.
class Overwritten extends Technology {
    shelf: Process | undefined;

    override async create(at: Context, name: string, image: string): Promise<Made> {
        const made = await super.create(at, name, image);
        this.shelf?.plant(
            store.name,
            name,
            written({
                id: name,
                image: 'other',
                made: '2026-11-30T09:00:00Z',
                name,
                operation: 'another',
                system: 'unread',
            }),
        );
        return made;
    }
}

// invariant: a make acts on its record only while the record holds its own token: the claim writes the token, the make
// goes on and takes back only a record that holds it, and a delete of a machine not made cancels its make by that token
// first.
describe('claimed', () => {
    test('testAMakeTouchesNoMachineItsClaimDidNotWrite: a make whose not-made machine was deleted, then made again from another image during its fetch, ends no machine and leaves the new one whole', async () => {
        // Given - sequoia absent from this Mac, and a fetch during which the not-made dev is deleted and made from base
        const source = `ghcr.io/cirruslabs/macos-sequoia-base@sha256:${'1'.repeat(64)}`;
        const technology = new Technology({ name: 'base' }).registry(source, 'macos');
        const host = owned(technology, inProcess());
        const phases = phasesOf('first', async (absent) => {
            await host.delete(context, 'dev');
            await host.create(context, ordered('dev', 'base'));
            await technology.fetch(context, absent, source);
        });

        // When - dev is made from sequoia, its fetch ends, and the fleet and dev's record are read
        const first = await code(host.create(phasedOn(context, phases), ordered('dev', 'sequoia')));
        const fleet = await host.machines(context);
        const [kept] = await host.book.get(context, 'dev');

        // Then - the first make is no machine and made no guest; the new dev, from base, is listed with its record
        expect([
            first,
            fleet.map((one) => `${one.id} ${one.state}`),
            kept?.image,
            technology
                .asked()
                .filter((one) => one.startsWith('create') || one.startsWith('delete')),
        ]).toStrictEqual([noMachine.code, ['dev stopped'], 'base', ['create dev base']]);
    });

    test('a make whose image is deleted once it claimed its machine says so, and that asking again fetches it', async () => {
        // Given - base on this Mac, deleted between the claim of dev and its make
        const technology = new Technology({ name: 'base' });
        const host = owned(technology, inProcess());
        const named: string[] = [];
        const phases: Phases = {
            ...phasesOf('first', nothingFetched),
            claimed: async (work, image) => {
                named.push(image);
                return await work();
            },
            made: async (_guests, work) => {
                await technology.delete(context, 'base');
                return await work(async (part) => await part());
            },
        };

        // When - dev is made from it
        const refused = await host
            .create(phasedOn(context, phases), ordered('dev', 'base'))
            .catch((error: unknown) => from(error));

        // Then - the claim named its image, and the refusal keeps its code and says what happened and what to do
        const mode = refused instanceof FailureError ? refused.mode : undefined;
        expect([named, mode?.code, mode?.when, mode?.repair]).toStrictEqual([
            ['base'],
            noImage.code,
            'the image was deleted while the machine was being made',
            'create the machine again: Spwn fetches the image first',
        ]);
    });

    test('a make that fails takes back no record its claim did not write: the new machine of its name stays whole', async () => {
        // Given - a fetch during which the not-made dev is deleted and made again from base, then which fails
        const technology = new Technology({ name: 'base' });
        const host = owned(technology, inProcess());
        const seen: string[] = [];
        const phases: Phases = {
            ...phasesOf('first', async () => {
                await host.delete(context, 'dev');
                await host.create(context, ordered('dev', 'base'));
                throw new Error('the fetch failed');
            }),
            undone: async (work) => {
                seen.push('undone');
                return await work();
            },
        };

        // When - dev is made from the absent sequoia, and its fetch fails
        const first = await host
            .create(phasedOn(context, phases), ordered('dev', 'sequoia'))
            .catch((error: unknown) => (error instanceof Error ? error.message : 'no error'));
        const fleet = await host.machines(context);
        const [kept] = await host.book.get(context, 'dev');

        // Then - the make failed with its fetch's failure, under its claim's keys again, and the new dev is whole
        expect([
            first,
            seen,
            fleet.map((one) => `${one.id} ${one.state}`),
            kept?.image,
            technology.asked().filter((one) => one.startsWith('delete')),
        ]).toStrictEqual(['the fetch failed', ['undone'], ['dev stopped'], 'base', []]);
    });

    test('a make whose record another make wrote over while its guest was made ends no machine, its guest gone, the other record whole', async () => {
        // Given - base held, and a hypervisor on which another make writes its record over dev's id as dev is made
        const technology = new Overwritten({ name: 'base' });
        const shelf = inProcess();
        technology.shelf = shelf;
        const host = owned(technology, shelf);
        const mine = phasedOn(context, phasesOf('mine', nothingFetched));

        // When - dev is made from base under its token
        const said = await code(host.create(mine, ordered('dev', 'base')));
        const [kept] = await host.book.get(context, 'dev');

        // Then - no machine; its own guest was deleted and the other make's record left as it was written
        expect([
            said,
            kept?.operation,
            technology
                .asked()
                .filter((one) => one.startsWith('create') || one.startsWith('delete')),
        ]).toStrictEqual([noMachine.code, 'another', ['create dev base', 'delete dev']]);
    });

    test('a make whose fetch failed is no image because of that failure, never a bare missing image', async () => {
        // Given - an image absent from this Mac, and a fetch of it that failed as the registry did not answer
        const technology = new Technology({ name: 'base' });
        const host = owned(technology, inProcess());
        const phases = phasesOf(
            'op-1',
            async () => await Promise.resolve(new Error('the registry did not answer')),
        );

        // When - dev is made from the absent sequoia
        const said = await host
            .create(phasedOn(context, phases), ordered('dev', 'sequoia'))
            .catch((error: unknown) => error);

        // Then - it is no image, its cause the fetch's failure, and no record is left
        expect([
            from(said).mode.code,
            said instanceof Error && said.message.endsWith(': the registry did not answer'),
            await host.made(context, 'dev'),
        ]).toStrictEqual([noImage.code, true, false]);
    });

    test('a delete of a machine not made stops the make its record names by its token, and one whose record names none stops nothing; each answers the fetch that goes on', async () => {
        // Given - dev, whose make runs and wrote its token, and half, cut by a program before tokens
        const technology = new Technology({ name: 'base' });
        const shelf = inProcess();
        shelf.plant(
            store.name,
            'dev',
            written({
                id: 'dev',
                image: 'sequoia',
                made: '2026-11-30T09:00:00Z',
                name: 'dev',
                operation: 'op-7',
                system: 'unread',
            }),
        );
        keep(shelf, 'half', 'unread');
        const host = owned(technology, shelf);
        const stopped: string[] = [];
        const stopping = stoppingOn(context, async (token) => {
            stopped.push(token);
            return await Promise.resolve({ image: 'sequoia', why: 'awaited' } as const);
        });

        // When - dev and half are deleted
        const dev = await host.delete(stopping, 'dev');
        const half = await host.delete(stopping, 'half');

        // Then - dev's make was stopped by its token, half's by none, and both records are gone
        expect([
            stopped,
            dev,
            half,
            await host.made(context, 'dev'),
            await host.made(context, 'half'),
        ]).toStrictEqual([['op-7'], { image: 'sequoia', why: 'awaited' }, undefined, false, false]);
    });

    test.each([
        ['asked', 'it was asked for on its own'],
        ['awaited', 'another machine waits for it'],
        ['ending', 'it was told to end and has not ended yet'],
        ['', ''],
    ] as const)(
        'a delete of a machine not made says the fetch that goes on, and none when none does (%s)',
        async (why, words) => {
            // Given - dev, whose make follows the fetch of its image, which goes on for that reason or ended
            const shelf = inProcess();
            const record = { id: 'dev', image: 'sequoia', name: 'dev', system: 'unread' } as const;
            shelf.plant(
                store.name,
                'dev',
                written({ ...record, made: '2026-11-30T09:00:00Z', operation: 'op-7' }),
            );
            const { calls } = over(owned(new Technology({ name: 'base' }), shelf), []);
            const left = why === '' ? undefined : { image: 'sequoia', why };
            const stopping = stoppingOn(
                typed(context, 'dev'),
                async () => await Promise.resolve(left),
            );

            // When - dev is deleted by its name, as a person asks it
            const deleting = calls.find((call) => call.meta().name === remove.name);
            const said = await deleting?.invoke(stopping, '{"name":"dev"}');

            // Then - the answer names the fetch and why it goes on, or holds no note
            expect(said).toStrictEqual({
                id: 'dev',
                name: 'dev',
                ...(why === ''
                    ? {}
                    : {
                          note: `The fetch of sequoia goes on: ${words}. \`${program} images list\` shows it.`,
                      }),
            });
        },
    );
});
