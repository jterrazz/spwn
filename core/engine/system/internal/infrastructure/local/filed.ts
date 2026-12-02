import {
    chmodSync,
    closeSync,
    constants as files,
    fstatSync,
    lstatSync,
    mkdirSync,
    openSync,
    readdirSync,
    rmSync,
    writeSync,
} from 'node:fs';

import type { Boot } from '../../../contract/kernel.ts';
import { described, done, settled } from './answered.ts';

// value: the verbs of the system's files that need no door, each run at once and answered as a promise settled with
// it; a descriptor closed through them is told to `closed` first, so that the process does not let it go again at its
// end.
export function filed(closed: (fd: number) => void): Omit<Boot, 'carried' | 'load'> {
    return {
        chmod: async (path, mode) =>
            await done(() => {
                chmodSync(path, mode);
            }),
        close: async (fd) => {
            closed(fd);
            return await done(() => {
                closeSync(fd);
            });
        },
        fstat: async (fd) => await settled(() => described(fstatSync(fd, { bigint: true }))),
        lstat: async (path) => await settled(() => described(lstatSync(path, { bigint: true }))),
        mkdir: async (path, mode) =>
            await done(() => {
                mkdirSync(path, { mode });
            }),
        openExclusive: async (path, mode) =>
            await settled(() =>
                openSync(
                    path,
                    files.O_WRONLY + files.O_CREAT + files.O_EXCL + files.O_NOFOLLOW,
                    mode,
                ),
            ),
        openFolder: async (path) =>
            await settled(() =>
                openSync(path, files.O_RDONLY + files.O_DIRECTORY + files.O_NOFOLLOW),
            ),
        readdir: async (path) => await settled(() => readdirSync(path)),
        rm: async (path) =>
            await done(() => {
                rmSync(path, { force: true });
            }),
        write: async (fd, bytes, at) => await settled(() => writeSync(fd, bytes, at)),
    };
}
