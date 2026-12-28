import { background } from '../../../../../kernel/confirmation/context.ts';
import { withBegins } from '../../../../../kernel/confirmation/doing.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import {
    base,
    clock,
    devGuest,
    fetched,
    pinned,
    plantAt,
} from '../../../__tests__/image/images.ts';
import { reclaimable } from '../../../composition.ts';
import { nextGuestOf } from '../../../internal/domain/image.ts';
import { store } from '../../../internal/infrastructure/own/record.ts';

// value: the two inventories read at opening, and what the engine is told when recovery can change them.
function inventory() {
    const shelf = inProcess();
    const list = shelf.list.bind(shelf);
    const reads: string[] = [];
    const acts: string[] = [];
    const context = withBegins(background(), (names) => {
        acts.push(...names);
        return () => {
            acts.push('end');
        };
    });
    shelf.list = async (asked, name) => {
        reads.push('images');
        return await list(asked, name);
    };
    const builds: { base: string; guest: string; identity: string }[] = [];
    const { settle } = reclaimable({
        builds: {
            unfinished: async () => {
                reads.push('builds');
                return builds;
            },
        },
        clock,
        open: async () => {
            acts.push('open');
            throw new Error('unavailable');
        },
        recipes: undefined,
        shelf,
    });
    const check = async () => await settle(context, () => undefined);
    const keep = (key = 'macos', when = fetched.toISOString()) => {
        plantAt(shelf, key, { fetched: when, name: 'macos', source: pinned });
    };
    return { acts, builds, check, keep, reads, shelf };
}

describe('opening', () => {
    test.each([false, true])(
        'one look at each inventory when all images are whole (installed %s)',
        async (installed) => {
            // Given - no interrupted build and either no image or a completed one under its own name
            const { acts, check, keep, reads } = inventory();
            if (installed) {
                keep();
            }

            // When - the engine first checks what an earlier one left
            const done = await check();

            // Then - it is done without opening a hypervisor or invalidating the facts of an image
            expect([done, reads, acts]).toStrictEqual([true, ['images', 'builds'], []]);
        },
    );

    test('a damaged record still takes the recovery path', async () => {
        // Given - an inventory with one unreadable record
        const { acts, check, shelf } = inventory();
        shelf.plant(store.name, 'macos', new Uint8Array());

        // When - the engine inspects the damage
        const done = await check();

        // Then - it kept both change notifications around recovery and left the record intact
        const [, found] = await shelf.get(background(), store.name, 'macos');
        expect([done, found, acts]).toStrictEqual([
            true,
            true,
            ['images.build', 'images.update', 'end'],
        ]);
    });

    test.each(['fetch', 'copy', 'build'])(
        'a possible interrupted %s opens and closes both acts even on failure',
        async (kind) => {
            // Given - a record that still needs a look, on a host that cannot answer
            const { acts, builds, check, keep } = inventory();
            if (kind === 'build') {
                builds.push({ base, guest: devGuest, identity: 'made' });
            } else if (kind === 'copy') {
                keep(nextGuestOf('macos'));
            } else {
                keep('macos', '');
            }

            // When - two successive attempts fail while asking the hypervisor
            const answers = [];
            for (const attempt of [1, 2]) {
                answers.push(await check().catch((error: unknown) => [attempt, String(error)]));
            }

            // Then - neither attempt hides the failure or leaves a change open
            const one = ['images.build', 'images.update', 'open', 'end'];
            expect(answers).toStrictEqual([
                [1, 'Error: unavailable'],
                [2, 'Error: unavailable'],
            ]);
            expect(acts).toStrictEqual([...one, ...one]);
        },
    );
});
