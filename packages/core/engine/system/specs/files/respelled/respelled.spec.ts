import { held } from '../../../../../kernel/failure/failure.ts';
import type { Ground } from '../../../__tests__/files/disk.ts';
import { context, Disk, filesOf } from '../../../__tests__/files/disk.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import type { Door, Kernel } from '../../../contract/kernel.ts';
import { integration, marked } from '../files.specification.ts';

// value: a door to a disk that ignores case: a folder opened or described by a name of another case is the one there.
function folding(door: Door): Door {
    const known = async (dir: number, name: string): Promise<string> => {
        const names = await door.readdir(dir);
        const all = 'errno' in names ? [] : names.value;
        return all.find((one) => one.toLowerCase() === name.toLowerCase()) ?? name;
    };
    return {
        ...door,
        fstatat: async (dir, path, flags) => await door.fstatat(dir, await known(dir, path), flags),
        openat: async (dir, name, flags, mode) =>
            await door.openat(dir, await known(dir, name), flags, mode),
    };
}

function ignoringCase(ground: Ground): Ground {
    const { kernel } = ground;
    const boot: Kernel['boot'] = {
        ...kernel.boot,
        load: async (fd, path) => {
            const load = await kernel.boot.load(fd, path);
            return 'door' in load ? { door: folding(load.door) } : load;
        },
    };
    return { ...ground, kernel: { ...kernel, boot } };
}

async function saidBy(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
        return 'done';
    } catch (error) {
        const refusal = held(error);
        return `${refusal?.mode.code ?? ''}:${refusal?.said() ?? String(error)}`;
    }
}

describe('respelled', () => {
    // invariant: a disk that ignores case opens `.NPM` for `.npm`: nothing is erased or told as erased, and the name
    // found is said.
    test.each(kernels(marked).filter(([name]) => name !== 'real'))(
        'a folder held under another case is refused with the name it has, and keeps every byte (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a disk that ignores case, with npm's folder and one below a parent, each in capitals
                const ground = ignoringCase(await open(kernelName, machines));
                const root = await ground.folder('home-');
                const [files, home] = [await filesOf(ground, root), new Disk(ground, root)];
                await home.lay('.NPM/index', 'theirs', 0o644);
                await home.lay('.Cache/tool/index', 'theirs too', 0o644);

                // When - each is identified and erased by the name its tool writes
                const said: string[] = [];
                for (const name of ['.npm', '.cache/tool', '.absent']) {
                    said.push(
                        await saidBy(async () => await files.identity(context, name)),
                        await saidBy(async () => {
                            await files.erase(context, name);
                        }),
                    );
                }
                return [
                    said,
                    await home.dataOf('.NPM/index'),
                    await home.dataOf('.Cache/tool/index'),
                ];
            });

            // Then - the identity names what the disk holds, no erase goes through, and nothing went
            expect(result.value).toStrictEqual([
                [
                    'system.no-folder:.NPM',
                    'system.no-folder:',
                    'system.no-folder:.Cache/tool',
                    'system.no-folder:.Cache/tool',
                    'system.no-folder:',
                    'system.no-folder:',
                ],
                'theirs',
                'theirs too',
            ]);
        },
    );
});
