import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Runner } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { tartHeld, tartUntrusted, unplaced } from '../../../contract/modes.ts';
import { programs } from './home.ts';
import { programBound, programIn, sumIn, summed } from './installed.ts';

// value: a release of `tart`: the archive URL and the SHA-256 published with that release.
export type Release = { readonly url: string; readonly digest: string };

// value: the release of `tart` this build places as the engine's own, the one the double of `packages/test` answers as.
export const pinned: Release = {
    digest: 'a95dda214b5f676298430d665a8174992e6b300dd20c653385b60481ae819ddf',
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

// value: the folder the release is placed in, from the engine's folder of data.
export const placeName = 'tart';

// value: what an archive may hold, as the oracle bounded its unpack: 256 MiB in all, 128 MiB in one entry, 512 entries;
// and the most its listing may say.
const archiveMost = 256 * 1024 * 1024;
const entryMost = 128 * 1024 * 1024;
const entriesMost = 512;
const listingMost = 4 * 1024 * 1024;

// invariant: the size a line of `tar --numeric-owner -tzv` states is read only where the system's own `tar` writes it:
// after the mode and nothing but numbers, a count of links, the owner and the group (`-rw-r--r--  0 501 20 10`) or the
// owner and the group as `501/20`, and right before the date (`Jan  2 15:04`, `Jan  2  2025` or `2026-01-02 15:04`). An
// owner is a number, so no name can spell a size and a date of its own; a line in any other shape is unread.
const sized =
    /^\S+\s+(?:\d+\s+\d+\s+\d+|\d+\/\d+)\s+(?<size>\d+)\s+(?:[A-Z][a-z]{2}\s+\d{1,2}\s+\S+|\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?)\s/u;

// value: the name a folder of the engine's data is placed under before it lands as `tart`, and the folder the door of
// the files leaves beside a landing it was interrupted in.
export const stagingPrefix = `${placeName}.placing-`;
const landingPrefix = `.${placeName}.spwn-`;

// value: the hidden name the door gives a folder a placing replaced, or left, once it took it away and could not empty
// it, whole: any other name of that look is somebody's own.
const asideName = new RegExp(
    String.raw`^\.+${placeName}(?:\.placing-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})?(?:\.spwn-[\da-f]{16})+$`,
    'u',
);

// value: how a folder of a placing is discarded: its own folders are closed to nobody but others, so one whose mode
// keeps its owner from writing is opened to them first.
const ours = { opening: true } as const;

// value: the failures of a placing that say by themselves why it stopped.
const settled: ReadonlySet<string> = new Set([tartHeld.code, tartUntrusted.code, unplaced.code]);

// value: a program of the system run on the release with the PATH of the system's folders alone; one that fails is
// `unplaced`, with what it said; what it said otherwise is answered.
async function ran(
    context: Context,
    runner: Runner,
    command: {
        readonly args: readonly string[];
        readonly most?: number;
        readonly program: string;
    },
    url: string,
): Promise<string> {
    const told = await runner.run(context, { ...command, env: [`PATH=${programs}`] });
    if (told.exit !== 0) {
        throw unplaced.because(url, new Error(told.errors));
    }
    return told.output;
}

// invariant: an archive is unpacked only once its listing, read by the system's own `tar` before anything lands, its
// owners as numbers, holds
// at most 512 entries, none of more than 128 MiB and no more than 256 MiB in all; a listing line this build cannot read
// the size of refuses the archive.
async function bounded(
    context: Context,
    runner: Runner,
    listing: { readonly archive: string; readonly url: string },
): Promise<void> {
    const { archive, url } = listing;
    const said = await ran(
        context,
        runner,
        { args: ['--numeric-owner', '-tzvf', archive], most: listingMost, program: unpacker },
        url,
    );
    const lines = said.split('\n').filter((line) => line !== '');
    if (lines.length > entriesMost) {
        throw unplaced.of(`${url}: its archive holds more than ${entriesMost} entries`);
    }
    let total = 0;
    for (const line of lines) {
        const size = sized.exec(line)?.groups?.size;
        if (size === undefined) {
            throw unplaced.of(
                `${url}: its archive lists an entry whose size this build cannot read`,
            );
        }
        if (Number(size) > entryMost) {
            throw unplaced.of(`${url}: its archive holds an entry of more than ${entryMost} bytes`);
        }
        total += Number(size);
    }
    if (total > archiveMost) {
        throw unplaced.of(`${url}: its archive holds more than ${archiveMost} bytes`);
    }
}

async function placed(
    context: Context,
    placing: Placing,
    release: Release,
    staging: string,
): Promise<void> {
    const { data, files, runner } = placing;
    const archiveIn = `${staging}/tart.tar.gz`;
    await ran(
        context,
        runner,
        {
            args: [
                '--disable',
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
                `${data}/${archiveIn}`,
                release.url,
            ],
            program: fetcher,
        },
        release.url,
    );
    const sum = await summed(context, files, archiveIn, fetchBound);
    if (sum !== release.digest) {
        throw unplaced.of(`${release.url}: the archive does not match the reviewed SHA-256`);
    }
    await bounded(context, runner, { archive: `${data}/${archiveIn}`, url: release.url });
    await ran(
        context,
        runner,
        {
            args: ['-xzf', `${data}/${archiveIn}`, '-C', `${data}/${staging}`],
            program: unpacker,
        },
        release.url,
    );
    await files.remove(context, archiveIn, { sum, there: true });
    const program = await summed(context, files, `${staging}/${programIn}`, programBound);
    await files.write(context, `${staging}/${sumIn}`, {
        data: new TextEncoder().encode(program),
        mode: 0o600,
        seen: { sum: '', there: false },
    });
}

// invariant: a folder a placing was killed in, which no engine finishes, never stays: every folder of the engine's data
// whose name is a staging one of a placing, or the folder the door leaves beside a landing it was interrupted in, is
// discarded whole before the engine's own `tart` is read. One the door will not discard, a link among them, is
// `unplaced`, naming it, and nothing it points at is followed. The hidden rest of a folder replaced before goes too; it
// stands in nobody's way, so one that will not go waits for the next open and stops nothing.
export async function swept(context: Context, files: Files): Promise<void> {
    for (const name of await files.list(context, '.')) {
        if (name.startsWith(stagingPrefix) || name.startsWith(landingPrefix)) {
            try {
                await files.discard(context, name, ours);
            } catch (error) {
                throw unplaced.because(name, error);
            }
        } else if (asideName.test(name)) {
            await files.discard(context, name, ours).catch(() => undefined);
        }
    }
}

// value: what a placing over a folder it left before asks right before it takes its place, which throws once that folder
// is no longer the engine's to replace.
export type Still = (context: Context) => Promise<void>;

// invariant: the release trades places with the folder it replaces in one step, so the place is never empty between the
// two; the one replaced is then discarded, and one that will not go is swept at the next open.
async function landed(context: Context, files: Files, staging: string, still?: Still) {
    if (still === undefined) {
        await files.move(context, staging, placeName);
        return;
    }
    await still(context);
    await files.exchange(context, staging, placeName);
    await files.discard(context, staging, ours).catch(() => undefined);
}

// invariant: the engine's own `tart` is placed only where nothing is, or over the folder its caller judged its own
// (`still`): any other folder `tart` of the engine's folder of data that holds anything is `unplaced` and left as it is. It is placed in a folder of its own beside it,
// `tart.placing-<random>`, made closed to everyone but the engine's account, and lands as `tart` as the last step,
// whole or not at all, so an engine killed in the middle leaves no `tart` behind. The archive of the release is fetched into
// that folder as a file by the system's own `curl`, which reads no configuration file, over https alone and handed no
// variable but the PATH of the system's folders; its listing is held to the bounds of an archive; and that same file is unpacked into the folder
// by the system's own `tar`, so no byte of the release ever passes through what a program says. The archive is then
// taken away, and the sum of the program placed is recorded beside it, which every run is held to. Both are summed chunk
// by chunk and never held whole: together they weigh twice the engine at rest. A fetch that fails,
// an archive past its bounds, an unpack that fails, or any step after the folder was made, is
// `unplaced`, and the folder is discarded whole, so nothing lands.
export async function install(
    context: Context,
    placing: Placing,
    release: Release,
    still?: Still,
): Promise<void> {
    const { files } = placing;
    const there = await files.list(context, '.');
    if (still === undefined && there.includes(placeName)) {
        throw unplaced.of(
            `${release.url}: ${placeName} already holds something, and it is never replaced`,
        );
    }
    const staging = `${stagingPrefix}${crypto.randomUUID()}`;
    await files.private(context, staging);
    try {
        await placed(context, placing, release, staging);
        await landed(context, files, staging, still);
    } catch (error) {
        await files.discard(context, staging, ours);
        throw settled.has(held(error)?.mode.code ?? '')
            ? error
            : unplaced.because(release.url, error);
    }
}
