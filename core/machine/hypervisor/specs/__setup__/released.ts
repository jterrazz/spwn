import { createHash } from 'node:crypto';

import type { Folders } from '../../../../engine/system/specs/__setup__/installed.ts';
import { tarGz } from '../../../../engine/system/specs/files/__setup__/archives.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { programName, sumName } from '../../internal/infrastructure/tart/installed.ts';
import { install, placeName } from '../../internal/infrastructure/tart/place.ts';
import { code } from './contract.ts';
import { diskIn } from './disk.ts';
import { fetching, realBut } from './release.adapter.ts';

// value: the sha256 of bytes in hand, as a release is pinned by.
export function sumOf(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
}

// value: a release as `tart` publishes one, a gzipped tar of the app, its program holding the words handed.
export function release(words: string): Uint8Array {
    return tarGz(
        { name: 'tart.app/' },
        { name: 'tart.app/Contents/' },
        { name: 'tart.app/Contents/MacOS/' },
        { body: words, name: 'tart.app/Contents/MacOS/tart', runs: true },
    );
}

// value: what an install left in the engine's folder of data: the code it failed with, empty when it placed; the
// program's words; whether its owner may run it; the sum recorded beside it; whether the archive and the folder `tart`
// are still there.
export type Placed = {
    readonly archive: boolean;
    readonly code: string;
    readonly folder: boolean;
    readonly program: string;
    readonly runs: boolean;
    readonly sum: string;
};

// invariant: the engine's own `tart` is installed from the archive handed, into a folder of
// data the chain hands, by a `curl` that writes the archive to the file it is told and the computer's own `tar`: the
// bytes of a real gzip, which are no text, never pass through what a program says.
export async function placedFrom(folders: Folders, archive: Uint8Array): Promise<Placed> {
    const folder = await diskIn(folders.folder);
    const runner = realBut(fetching(archive));
    const told = await code(
        install(
            background(),
            { data: folder.root, files: folder.files, runner },
            { digest: sumOf(archive), url: 'https://example.test/tart.tar.gz' },
        ),
    );
    const program = folder.holds(programName);
    return {
        archive: folder.there(`${placeName}/tart.tar.gz`),
        code: told,
        folder: folder.there(placeName),
        program: new TextDecoder().decode(program.bytes),
        runs: program.mode % 0o200 >= 0o100,
        sum: new TextDecoder().decode(folder.holds(sumName).bytes),
    };
}
