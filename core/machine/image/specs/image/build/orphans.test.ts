import { background, withMaintenance } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Orphan, Works } from '../../../../hypervisor/contract/work.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { reclaimable } from '../../../composition.ts';
import {
    base,
    builder,
    clock,
    code,
    devFile,
    devGuest,
    from,
    pinned,
    plant,
} from '../__setup__/images.ts';
import { answering } from '../__setup__/replaced.ts';

const context = background();
const fetching: Orphan = { act: 'fetch', guest: 'macos', kept: 'one' };
const building: Orphan = { act: 'build', guest: devGuest, kept: 'two' };

// value: the images over a hypervisor where earlier engines left the programs given, each written `end <guest>` in
// `asked` once it is told to end, among what the hypervisor is asked.
function leftWith(...orphans: readonly Orphan[]) {
    const technology = new Technology().registry(pinned, 'macos');
    const left = [...orphans];
    const asked: string[] = [];
    const works: Works = {
        end: async (_context, one) => {
            left.splice(left.indexOf(one), 1);
            asked.push(`end ${one.guest}`);
            await Promise.resolve();
        },
        left: async () => await Promise.resolve([...left]),
    };
    const fetch = technology.fetch.bind(technology);
    technology.fetch = async (...given) => {
        asked.push(`fetch ${given[1]}`);
        return await fetch(...given);
    };
    Object.assign(technology, { works });
    const shelf = inProcess();
    const [images, built] = builder(technology, shelf, new Map([[devFile, from(base)]]));
    return { asked, built, images, shelf, technology };
}

const unfinished = { fetched: '', name: 'macos', source: pinned };

// invariant: a fetch whose engine ended goes on, is said by the list, and is ended by the one command it names; a build
// whose engine ended is ended by the next engine with nobody asking.
describe('orphans', () => {
    test('the list says a fetch an ended engine left running, and the command it names ends it', async () => {
        // Given - macos, whose fetch goes on with no engine
        const { asked, images, shelf } = leftWith(fetching);
        plant(shelf, unfinished);

        // When - the images are listed, macos is deleted, and they are listed again
        const { images: before } = await images.list(context, {});
        const deleted = await answering(
            'macos',
            async (typed) => await images.delete(typed, { image: 'macos' }),
        );
        const { images: after } = await images.list(context, {});

        // Then - it read interrupted with that command, the fetch was ended, and nothing is said of it any more
        const row = before.find((one) => one.name === 'macos');
        expect([
            row?.state,
            row?.repair?.includes('images delete macos --confirm macos'),
            row?.way,
            deleted,
            asked,
            after.some((one) => one.state === 'interrupted'),
        ]).toStrictEqual([
            'interrupted',
            true,
            { act: 'delete', image: 'macos' },
            { name: 'macos' },
            ['end macos'],
            false,
        ]);
    });

    test('a new fetch of that image ends the one left first, so two never fetch it at once', async () => {
        // Given - macos, whose fetch goes on with no engine
        const { asked, images, shelf } = leftWith(fetching);
        plant(shelf, unfinished);

        // When - macos is fetched again
        const said = await code(images.update(context, { image: 'macos' }));

        // Then - the one left ended before the new one began
        expect([said, asked]).toStrictEqual(['', ['end macos', 'fetch macos']]);
    });

    test('a new build of an image ends what a cut one left running first', async () => {
        // Given - dev, whose build was cut with a program of it still running
        const { asked, built, images, technology } = leftWith(building);
        await technology.fetch(context, devGuest, base);
        built.made.set(devGuest, base);
        built.proved.set(devGuest, await technology.identity(context, devGuest));
        asked.length = 0;

        // When - dev is built again
        const said = await code(images.build(context, { machinefile: devFile }));

        // Then - it was ended before the base was fetched again
        expect([said, asked]).toStrictEqual(['', [`end ${devGuest}`, `fetch ${devGuest}`]]);
    });

    test('an engine that opens ends what a build left running, and leaves a fetch to its owner', async () => {
        // Given - a fetch and a build, both with no engine
        const { asked, built, shelf, technology } = leftWith(fetching, building);
        plant(shelf, unfinished);
        built.made.set(devGuest, base);
        const { settle } = reclaimable({
            builds: built.builds(),
            clock,
            open: async () => await Promise.resolve(fake(technology)),
            recipes: undefined,
            shelf,
        });

        // When - the engine that opened settles what was left
        const told: string[] = [];
        await settle(
            withMaintenance(context, () => () => undefined),
            (said) => {
                told.push(said);
            },
        );

        // Then - only the build's program was ended, and said
        expect([asked, told[0]]).toStrictEqual([
            [`end ${devGuest}`],
            `what an interrupted image build left running for ${devGuest} was ended`,
        ]);
    });

    test('a fetch of another image is left alone by a delete', async () => {
        // Given - macos fetched by nobody's engine, and dev whose fetch never ended
        const { asked, images, shelf } = leftWith(fetching);
        plant(shelf, unfinished);
        plant(shelf, { fetched: '', name: 'dev', source: base });

        // When - dev is deleted
        await answering('dev', async (typed) => await images.delete(typed, { image: 'dev' }));

        // Then - the fetch of macos was told nothing
        expect(asked).toStrictEqual([]);
    });
});
