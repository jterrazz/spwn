import type { Files } from '../../../../../engine/system/contract/files.ts';
import type { Installs } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { tartMissing, tartUntrusted } from '../../../contract/modes.ts';
import type { Shown } from '../../../contract/show.ts';
import { find, place, sealed } from './installed.ts';
import type { On } from './installed.ts';
import { vacant } from './vacant.ts';

// value: what the engine's own copy is read through: its folder of data by its absolute path, the door of that folder,
// the door of installs, and the system the engine runs on.
export type Reading = {
    readonly data: string;
    readonly files: Files;
    readonly installs: Installs;
    readonly on: On;
};

// value: the name the hypervisor in use is shown under.
export const technology = 'Tart';

// value: the Info.plist of the engine's own copy, below its folder of data, and the most of it read.
const infoName = 'tart/tart.app/Contents/Info.plist';
const infoBound = 64 * 1024;

// invariant: a version is read only as the plist writes it right after its key, and only when it is one to four
// numbers joined by dots: nothing else of the file crosses the wire.
const versioned =
    /<key>CFBundleShortVersionString<\/key>\s*<string>(?<version>\d{1,6}(?:\.\d{1,6}){0,3})<\/string>/u;

async function versionOf(context: Context, files: Files): Promise<string | undefined> {
    try {
        const info = await files.read(context, infoName, infoBound);
        return versioned.exec(new TextDecoder().decode(info.bytes))?.groups?.version;
    } catch {
        return undefined;
    }
}

// invariant: the copy is held to what a run holds it to, its place and its sum, and nothing is swept, placed or run:
// a copy the engine would run is `trusted`; one it would refuse is `untrusted`, a copy whose place, sum or bytes could
// not be read included, since a run refuses it too, and so is a folder left without its program that the engine would
// not replace; none at its place, where the engine would place one, is `not-placed`; and a folder of data that could
// not be opened, or a failure that is none of those refusals, is `not-read`.
async function judged(context: Context, { data, files, installs, on }: Reading): Promise<void> {
    try {
        await find(context, installs, on, place(data));
        await sealed(context, files);
    } catch (error) {
        if (on === 'darwin' && held(error)?.mode.code === tartMissing.code) {
            await vacant(context, { data, files });
        }
        throw error;
    }
}

export async function shown(
    context: Context,
    reading: (context: Context) => Promise<Reading>,
): Promise<Shown> {
    let read: Reading;
    try {
        read = await reading(context);
    } catch {
        return { name: technology, trust: 'not-read' };
    }
    try {
        await judged(context, read);
    } catch (error) {
        const code = held(error)?.mode.code;
        if (code === tartMissing.code) {
            return { name: technology, trust: 'not-placed' };
        }
        return { name: technology, trust: code === tartUntrusted.code ? 'untrusted' : 'not-read' };
    }
    const version = await versionOf(context, read.files);
    return version === undefined
        ? { name: technology, trust: 'trusted' }
        : { name: technology, trust: 'trusted', version };
}
