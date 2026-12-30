import {
    appendFileSync,
    existsSync,
    linkSync,
    statSync,
    truncateSync,
    writeFileSync,
} from 'node:fs';

import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import { ticked } from '../../../__tests__/files/born.ts';
import { bytes, code, context, text } from '../../../__tests__/files/disk.ts';
import { asLaid, fifo, hazardous, link, untouched } from '../../../__tests__/files/hazardous.ts';
import { realKernels, settled } from '../../../__tests__/files/real.ts';

const title = 'testTheDoorHoldsWhatOnlyARealFolderHolds';
const none = { sum: '', there: false };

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
        `${title}: a file with a hole takes the blocks written, never its length (%s)`,
        async (_name, open) => {
            // Given - a file of a mebibyte written, made a gibibyte long
            const [files, home] = await hazardous(open);
            await files.write(context, 'disk.img', {
                data: new Uint8Array(1024 * 1024).fill(1),
                mode: 0o600,
                seen: none,
            });
            truncateSync(home.at('disk.img'), 1024 * 1024 * 1024);

            // When - what it takes is asked
            const takes = await files.fileTakes?.(context, 'disk.img');

            // Then - the blocks the system counts, far below its length
            expect(takes).toBe(statSync(home.at('disk.img')).blocks * 512);
            expect(takes).toBeGreaterThanOrEqual(1024 * 1024);
            expect(takes).toBeLessThan(16 * 1024 * 1024);
        },
    );

    test.each(realKernels())(
        `${title}: a file keeps the instant it was made through a write in place, and another has its own (%s)`,
        async (_name, open) => {
            // Given - two files, the second made once the disk's clock moved
            const [files, home] = await hazardous(open);
            writeFileSync(home.at('disk.img'), 'one');
            ticked(home.at('disk.img'));
            writeFileSync(home.at('other.img'), 'one');
            const born = await files.fileBorn?.(context, 'disk.img');

            // When - the first one is written and made longer
            appendFileSync(home.at('disk.img'), 'two');
            truncateSync(home.at('disk.img'), 1024 * 1024);

            // Then - it is the instant the system says, the same as before
            const { birthtimeNs } = statSync(home.at('disk.img'), { bigint: true });
            expect([born, await files.fileBorn?.(context, 'disk.img')]).toStrictEqual([
                birthtimeNs,
                birthtimeNs,
            ]);
            const other = await files.fileBorn?.(context, 'other.img');
            expect(other).not.toBe(born);
        },
    );

    test.each(realKernels())(
        `${title}: a pipe under a folder is listed by its name, is no folder, and nothing waits on it (%s)`,
        async (_name, open) => {
            // Given - a pipe in a folder
            const [files, home] = await hazardous(open);
            await home.folder('places');
            fifo(home.at('places/pipe'));

            // When - the folder is listed, and the pipe is listed as a folder
            const told = [
                await files.list(context, 'places'),
                await code(async () => await files.list(context, 'places/pipe')),
            ];

            // Then - the pipe is listed by its name and is no folder
            expect(told).toStrictEqual([['pipe'], 'system.no-folder']);
        },
    );

    test.each(realKernels())(
        `${title}: a folder swapped for a link and back while it is read and written never lets one through (%s)`,
        async (_name, open) => {
            // Given - a folder of the home, swapped for a link outside and back by another, over and over, which lets the
            // Given - thread go after each turn as another process would, so a read made off the thread still comes back
            const [files, home, outside] = await hazardous(open);
            await home.lay('folder/config', 'ours', 0o644);
            const state = { stop: false, turns: 0 };
            const swapping = async (): Promise<void> => {
                while (!state.stop) {
                    await home.ground.rename(home.at('folder'), home.at('kept'));
                    await link(home, outside.at('folder'), 'folder');
                    await home.ground.remove(home.at('folder'));
                    await home.ground.rename(home.at('kept'), home.at('folder'));
                    state.turns += 1;
                    await Bun.sleep(0);
                }
            };

            // When - the file is read and a file written beside it, while it swaps
            const reading = async (): Promise<number> => {
                let through = 0;
                for (let turn = 0; turn < 500; turn += 1) {
                    const read = await files
                        .read(context, 'folder/config', 1024)
                        .catch(() => undefined);
                    through += read !== undefined && text(read.bytes) === 'theirs' ? 1 : 0;
                    await files
                        .write(context, 'folder/made', {
                            data: bytes('ours'),
                            mode: 0o644,
                            seen: none,
                        })
                        .catch(() => undefined);
                }
                state.stop = true;
                return through;
            };
            const [through] = await Promise.all([reading(), swapping()]);

            // Then - no read went through the link, the folder was swapped, and nothing outside changed
            expect([through, state.turns > 0, ...(await untouched(outside))]).toStrictEqual([
                0,
                true,
                ...asLaid,
            ]);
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

    // invariant: a disk that ignores case opens a link by any spelling of its name, and each is refused as the link; a
    // disk that tells case has only the one spelled as it was laid.
    test.each(realKernels())(
        'real-only: a link outside the home is refused by every spelling of its name the disk knows it by (%s)',
        async (_name, open) => {
            // Given - a link to a folder outside the home, and whether this disk knows it by another spelling
            const [files, home, outside] = await hazardous(open);
            await link(home, outside.at('folder'), 'out');
            const alike = existsSync(home.at('OUT'));

            // When - a file below each spelling is read, written and erased with its folder
            const told = [];
            for (const name of ['out', 'OUT', 'oUt']) {
                told.push([
                    await code(async () => await files.read(context, `${name}/config`, 1024)),
                    await code(async () => await files.list(context, name)),
                    await code(async () => {
                        await files.write(context, `${name}/config`, {
                            data: bytes('ours'),
                            mode: 0o644,
                            seen: none,
                        });
                    }),
                    await code(async () => {
                        await files.erase(context, name);
                    }),
                ]);
            }

            // Then - every spelling the disk knows is told as the link, alike, and nothing outside changed
            const known = alike ? told : told.slice(0, 1);
            const refused = ['system.link', 'system.link', 'system.link', 'system.link'];
            expect([...known, ...(await untouched(outside))]).toStrictEqual([
                ...known.map(() => refused),
                ...asLaid,
            ]);
        },
    );
});
