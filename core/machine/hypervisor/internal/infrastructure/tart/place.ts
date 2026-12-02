import type { Bounds, Files } from '../../../../../engine/system/contract/files.ts';
import type { Runner } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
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

// value: the program that fetches the release, by its absolute path, and how much of it is taken: the archive of
// 2.42.0 is 22,983,178 bytes, and what it unpacks to is held to the bounds below.
const fetcher = '/usr/bin/curl';
const fetchBound = 32 * 1024 * 1024;

const unpacked: Bounds = { entries: 512, most: 256 * 1024 * 1024, mostEach: 128 * 1024 * 1024 };

async function fetched(runner: Runner, context: Context, release: Release): Promise<Uint8Array> {
    let ran;
    try {
        ran = await runner.run(context, {
            args: [
                '--fail',
                '--silent',
                '--show-error',
                '--location',
                '--proto',
                '=https',
                '--proto-redir',
                '=https',
                release.url,
            ],
            env: [`PATH=${programs}`],
            most: fetchBound,
            program: fetcher,
        });
    } catch (error) {
        throw unplaced.because(release.url, error);
    }
    if (ran.exit !== 0) {
        throw unplaced.because(release.url, new Error(ran.errors));
    }
    return new TextEncoder().encode(ran.output);
}

// invariant: the engine's own `tart` is placed only where nothing is. The pinned archive is fetched by the system's own
// `curl`, over https alone and handed no variable but the PATH of the system's folders, its sum is held to the one this
// build pins, and it is unpacked whole into the folder `tart` of the engine's folder of data, through the door of that
// folder, or nothing lands, and the sum of the program placed is recorded beside it, which every run is held to. A
// fetch that fails, or bytes of another sum, are `unplaced`, and nothing is written. The runner hands what a program
// says as text, so the archive is the bytes of that text: an archive that is no text is of another sum, and places
// nothing.
export async function install(
    context: Context,
    runner: Runner,
    files: Files,
    release: Release,
): Promise<void> {
    const archive = await fetched(runner, context, release);
    const got = summed(archive);
    if (got !== release.sum) {
        throw unplaced.of(`${release.url}: its sum is ${got}, and this build pins ${release.sum}`);
    }
    try {
        await files.unpack(context, archive, 'tart', unpacked);
        const placed = await files.read(context, programName, programBound);
        await files.write(context, sumName, {
            data: new TextEncoder().encode(summed(placed.bytes)),
            mode: 0o600,
            seen: { sum: '', there: false },
        });
    } catch (error) {
        throw unplaced.because(release.url, error);
    }
}
