import { context } from '../../../__tests__/files/disk.ts';
import type { Disk, Ground } from '../../../__tests__/files/disk.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { once, raced } from '../../../__tests__/files/races/raced.ts';
import type { Answer, Stat } from '../../../contract/kernel.ts';
import { integration, marked } from '../files.specification.ts';

// value: the folder a disk is mounted at, by its number, none while nothing is mounted.
type Mounted = { ino: bigint | undefined };

// invariant: the kernel says of the folder a disk is mounted at what a real one says: another file system, whether it
// is asked by its name or once it is open.
function mounting(ground: Ground, mounted: Mounted): Ground {
    const seen = <Told extends Stat>(told: Answer<Told>): Answer<Told> =>
        'value' in told && told.value.ino === mounted.ino
            ? { value: { ...told.value, dev: told.value.dev + 1n } }
            : told;
    const { boot } = ground.kernel;
    const load: typeof boot.load = async (fd, path) => {
        const told = await boot.load(fd, path);
        if (!('door' in told)) {
            return told;
        }
        const { door } = told;
        return {
            door: {
                ...door,
                fstatat: async (dir, name, flags) => seen(await door.fstatat(dir, name, flags)),
            },
        };
    };
    const fstat: typeof boot.fstat = async (fd) => seen(await boot.fstat(fd));
    return { ...ground, kernel: { ...ground.kernel, boot: { ...boot, fstat, load } } };
}

async function laid(home: Disk): Promise<bigint | undefined> {
    await home.lay('.npm/a/index', 'ours', 0o644);
    await home.lay('.npm/disk/photo', 'theirs', 0o644);
    await home.lay('.npm/z/index', 'after', 0o644);
    const stat = await home.ground.stat(home.at('.npm/disk'));
    return stat?.ino;
}

describe('disks', () => {
    test.each(kernels(marked))(
        'a folder with a disk mounted in it is not erased, and nothing of it moves (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder with a disk mounted at a folder in it
                const mounted: Mounted = { ino: undefined };
                const ground = mounting(await open(kernelName, machines), mounted);
                const [files, home] = await raced(ground, async () => undefined);
                mounted.ino = await laid(home);

                // When - the cache folder is erased
                const said = await files
                    .erase(context, '.npm')
                    .then(() => 'done')
                    .catch(String);
                return [
                    said.includes('.npm/disk'),
                    said.includes('what is left'),
                    await home.names('.'),
                    await home.names('.npm'),
                    await home.dataOf('.npm/disk/photo'),
                ];
            });

            // Then - it is refused by the name of the disk, and all of it is where it was
            expect(result.value).toStrictEqual([
                true,
                false,
                ['.npm'],
                ['a', 'disk', 'z'],
                'theirs',
            ]);
        },
    );

    test.each(kernels(marked))(
        'a disk mounted in a folder already being erased is not entered, and what is left is named (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder, and a disk mounted in it once it was judged, as it is moved away
                const mounted: Mounted = { ino: undefined };
                const later: Mounted = { ino: undefined };
                const ground = mounting(await open(kernelName, machines), mounted);
                const [files, home] = await raced(
                    ground,
                    once(
                        'renameat',
                        (name) => name === '.npm',
                        async () => {
                            mounted.ino = later.ino;
                        },
                    ),
                );
                later.ino = await laid(home);

                // When - the cache folder is erased
                const said = await files
                    .erase(context, '.npm')
                    .then(() => 'done')
                    .catch(String);
                const [left = 'nothing'] = await home.names('.');
                return [
                    said.includes(`what is left of it is ${left}; remove it by hand`),
                    left.startsWith('..npm.spwn-'),
                    await home.names(left),
                    await home.dataOf(`${left}/disk/photo`),
                    await home.dataOf(`${left}/z/index`),
                ];
            });

            // Then - the disk keeps its file, what comes after it too, and the folder left is named
            expect(result.value).toStrictEqual([true, true, ['disk', 'z'], 'theirs', 'after']);
        },
    );
});
