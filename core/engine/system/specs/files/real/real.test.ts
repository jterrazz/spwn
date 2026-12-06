import { linkSync } from 'node:fs';

import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import type { Files } from '../../../contract/files.ts';
import { bytes, code, context, text } from '../__setup__/disk.ts';
import type { Disk } from '../__setup__/disk.ts';
import { asLaid, fifo, hazardous, link, untouched } from '../__setup__/hazardous.ts';
import { realKernels, settled } from '../__setup__/real.ts';

const title = 'testTheDoorHoldsWhatOnlyARealFolderHolds';
const none = { sum: '', there: false };

// value: what a read of a name answers: the text of the file, or the code of its refusal.
async function readOf(files: Files, name: string): Promise<string> {
    try {
        const told = await files.read(context, name, 1024);
        return text(told.bytes);
    } catch (error) {
        return from(error).mode.code;
    }
}

// value: the steps of one swap of the home's folder for a link outside and back, as another would make them.
function swapSteps(home: Disk, outside: Disk): readonly (() => Promise<void>)[] {
    return [
        async (): Promise<void> => {
            await home.ground.rename(home.at('folder'), home.at('kept'));
        },
        async (): Promise<void> => {
            await link(home, outside.at('folder'), 'folder');
        },
        async (): Promise<void> => {
            await home.ground.remove(home.at('folder'));
        },
        async (): Promise<void> => {
            await home.ground.rename(home.at('kept'), home.at('folder'));
        },
    ];
}

describe('real', () => {
    afterEach(settled);

    test.each(realKernels())(
        `${title}: a pipe is no file, and nothing waits on it (%s)`,
        async (_name, open) => {
            // Given - a pipe at a name, and a pipe at a folder's name
            const [files, home] = await hazardous(open);
            fifo(home.at('pipe'));
            fifo(home.at('folder'));

            // When - the pipe is read and written, and a name below the other is read
            const told = [
                await code(async () => await files.read(context, 'pipe', 1024)),
                await code(async () => {
                    await files.write(context, 'pipe', {
                        data: bytes('x'),
                        mode: 0o644,
                        seen: none,
                    });
                }),
                await code(async () => await files.read(context, 'folder/inside', 1024)),
            ];

            // Then - the pipe is no file, and nothing waited on it
            expect(told).toStrictEqual([
                'system.not-a-file',
                'system.not-a-file',
                'system.no-folder',
            ]);
        },
    );

    test.each(realKernels())(
        `${title}: a pipe under a folder is listed by its name, is no folder, and nothing waits on it (%s)`,
        async (_name, open) => {
            // Given - a pipe in a folder
            const [files, home] = await hazardous(open);
            await home.folder('agents');
            fifo(home.at('agents/pipe'));

            // When - the folder is listed, and the pipe is listed as a folder
            const told = [
                await files.list(context, 'agents'),
                await code(async () => await files.list(context, 'agents/pipe')),
            ];

            // Then - the pipe is listed by its name and is no folder
            expect(told).toStrictEqual([['pipe'], 'system.no-folder']);
        },
    );

    test.each(realKernels())(
        `${title}: a folder swapped for a link and back while it is read and written never lets one through (%s)`,
        async (_name, open) => {
            // Given - a folder of the home, swapped for a link outside and back by another, over and over, which
            // Given - lets the thread go after each step as another process would, so a read or a write may meet any
            // Given - of its states
            const [files, home, outside] = await hazardous(open);
            await home.lay('folder/config', 'ours', 0o644);
            const state = { stop: false, turns: 0 };
            const swapping = async (): Promise<void> => {
                const steps = swapSteps(home, outside);
                while (!state.stop) {
                    for (const step of steps) {
                        await step();
                        await Bun.sleep(0);
                    }
                    state.turns += 1;
                }
            };

            // When - the file is read and a file written beside it, while it swaps, the thread let go after each turn
            const reading = async (): Promise<readonly [number, number]> => {
                let through = 0;
                let links = 0;
                for (let turn = 0; turn < 500; turn += 1) {
                    const read = await readOf(files, 'folder/config');
                    through += read === 'theirs' ? 1 : 0;
                    links += read === 'system.link' ? 1 : 0;
                    await files
                        .write(context, 'folder/made', {
                            data: bytes('ours'),
                            mode: 0o644,
                            seen: none,
                        })
                        .catch(() => undefined);
                    await Bun.sleep(0);
                }
                state.stop = true;
                return [through, links];
            };
            const [[through, links]] = await Promise.all([reading(), swapping()]);

            // Then - no read went through the link: the reads that met it were refused as a link, by the folder
            // Then - opened with no link followed; the folder was swapped, and nothing outside changed
            expect([
                through,
                links > 0,
                state.turns > 0,
                ...(await untouched(outside)),
            ]).toStrictEqual([0, true, true, ...asLaid]);
        },
    );

    test.each(realKernels())(
        `${title}: a folder another holds keeps a write out until it is let go, and a done context ends the wait (%s)`,
        async (_name, open) => {
            // Given - the home held by a lock another took
            const [files, home] = await hazardous(open);
            const { door, kernel } = home.ground;
            const opened = await kernel.boot.openFolder(home.root);
            if ('errno' in opened) {
                throw new Error('the home cannot be opened');
            }
            const holder = opened.value;
            await door.flock(holder, door.constants.LOCK_EX + door.constants.LOCK_NB);

            // When - a write waits 200 ms, then another waits while the lock is let go after 50 ms
            const [waited, cancel] = withCancel(context);
            const waiting = code(async () => {
                await files.write(waited, 'config', {
                    data: bytes('ours'),
                    mode: 0o644,
                    seen: none,
                });
            });
            await Bun.sleep(200);
            cancel();
            const held = await waiting;
            const landedWhileHeld = await home.fileAt('config');
            const ended = files.write(context, 'config', {
                data: bytes('ours'),
                mode: 0o644,
                seen: none,
            });
            await Bun.sleep(50);
            await door.flock(holder, door.constants.LOCK_UN);
            await ended;
            await kernel.boot.close(holder);

            // Then - the first was interrupted and left nothing, the second landed once let go
            expect([held, landedWhileHeld, await home.dataOf('config')]).toStrictEqual([
                'system.interrupted',
                false,
                'ours',
            ]);
        },
    );

    test.each(realKernels())(
        'real-only: a pipe is neither a file nor a folder to trade places with (%s)',
        async (_name, open) => {
            // Given - a pipe and a file of one folder
            const [files, home] = await hazardous(open);
            fifo(home.at('pipe'));
            await home.lay('file', 'ours', 0o644);

            // When - they are traded, each way
            const told = [
                await code(async () => {
                    await files.exchange(context, 'pipe', 'file');
                }),
                await code(async () => {
                    await files.exchange(context, 'file', 'pipe');
                }),
            ];

            // Then - both are refused, and the file stays at its name
            expect([...told, await home.dataOf('file')]).toStrictEqual([
                'system.not-a-file',
                'system.not-a-file',
                'ours',
            ]);
        },
    );

    test.each(realKernels())(
        'real-only: a second name of a file outside the home is neither read nor written, and the file outside is untouched (%s)',
        async (_name, open) => {
            // Given - a name in the home that is a second name of a file outside it
            const [files, home, outside] = await hazardous(open);
            linkSync(outside.at('target'), home.at('authorized_keys'));

            // When - it is read and written
            const told = [
                await code(async () => await files.read(context, 'authorized_keys', 1024)),
                await code(async () => {
                    await files.write(context, 'authorized_keys', {
                        data: bytes('ours'),
                        mode: 0o600,
                        seen: none,
                    });
                }),
            ];

            // Then - both are refused, and nothing outside changed
            expect([...told, ...(await untouched(outside))]).toStrictEqual([
                'system.two-names',
                'system.two-names',
                ...asLaid,
            ]);
        },
    );
});
