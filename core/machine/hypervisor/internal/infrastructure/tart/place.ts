import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Runner } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { unplaced } from '../../../contract/modes.ts';
import { programs } from './home.ts';
import { programBound, programName, summed, sumName } from './installed.ts';

// value: a release of `tart`: where its archive is fetched, and the sha256 its bytes must have.
export type Release = { readonly sum: string; readonly url: string };

// value: the release of `tart` this build places as the engine's own, the one the double of `packages/test` answers as,
// and the sum of its archive as that release publishes it.
export const pinned: Release = {
    sum: 'a95dda214b5f676298430d665a8174992e6b300dd20c653385b60481ae819ddf',
    url: 'https://github.com/cirruslabs/tart/releases/download/2.42.0/tart.tar.gz',
};

// value: what a release is placed with: the engine's folder of data by its absolute path, the door of that folder, and
// the runner its two programs are run by.
export type Placing = { readonly data: string; readonly files: Files; readonly runner: Runner };

// value: the programs that fetch the release and unpack it, by their absolute paths, and how much is fetched: the
// archive of 2.42.0 is 22,983,178 bytes.
export const fetcher = '/usr/bin/curl';
export const unpacker = '/usr/bin/tar';
const fetchBound = 32 * 1024 * 1024;

// value: the folder the release is placed in, and the name its archive is fetched to inside it, from the engine's
// folder of data.
export const placeName = 'tart';
export const archiveName = `${placeName}/tart.tar.gz`;

// value: a program of the system run on the release with the PATH of the system's folders alone; one that fails is
// `unplaced`, with what it said.
async function ran(
    context: Context,
    runner: Runner,
    command: { readonly args: readonly string[]; readonly program: string },
    url: string,
): Promise<void> {
    const told = await runner.run(context, { ...command, env: [`PATH=${programs}`] });
    if (told.exit !== 0) {
        throw unplaced.because(url, new Error(told.errors));
    }
}

async function placed(context: Context, placing: Placing, release: Release): Promise<void> {
    const { data, files, runner } = placing;
    await ran(
        context,
        runner,
        {
            args: [
                '--fail',
                '--silent',
                '--show-error',
                '--location',
                '--proto',
                '=https',
                '--proto-redir',
                '=https',
                '--max-filesize',
                String(fetchBound),
                '--output',
                `${data}/${archiveName}`,
                release.url,
            ],
            program: fetcher,
        },
        release.url,
    );
    const archive = await files.read(context, archiveName, fetchBound);
    const got = summed(archive.bytes);
    if (got !== release.sum) {
        throw unplaced.of(`${release.url}: its sum is ${got}, and this build pins ${release.sum}`);
    }
    await ran(
        context,
        runner,
        {
            args: ['-xzf', `${data}/${archiveName}`, '-C', `${data}/${placeName}`],
            program: unpacker,
        },
        release.url,
    );
    await files.remove(context, archiveName, archive.seen);
    const program = await files.read(context, programName, programBound);
    await files.write(context, sumName, {
        data: new TextEncoder().encode(summed(program.bytes)),
        mode: 0o600,
        seen: { sum: '', there: false },
    });
}

// invariant: the engine's own `tart` is placed only where nothing is: a folder `tart` of the engine's folder of data
// that holds anything already is `unplaced` and left as it is. The folder is made closed to everyone but the engine's
// account; the pinned archive is fetched into it as a file by the system's own `curl`, over https alone and handed no
// variable but the PATH of the system's folders; its bytes, read back through the door of the folder, are held to the
// sum this build pins; and that same file is unpacked into the folder by the system's own `tar`, so no byte of the
// release ever passes through what a program says. The archive is then taken away, and the sum of the program placed is
// recorded beside it, which every run is held to. A fetch that fails, bytes of another sum, an unpack that fails, or any
// step after the folder was made, is `unplaced`, and the folder is discarded whole, so nothing lands.
export async function install(context: Context, placing: Placing, release: Release): Promise<void> {
    const { files } = placing;
    const there = await files.list(context, '.');
    if (there.includes(placeName)) {
        throw unplaced.of(
            `${release.url}: ${placeName} already holds something, and it is never replaced`,
        );
    }
    await files.private(context, placeName);
    try {
        await placed(context, placing, release);
    } catch (error) {
        await files.discard(context, placeName);
        throw held(error)?.mode.code === unplaced.code
            ? error
            : unplaced.because(release.url, error);
    }
}
