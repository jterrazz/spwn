import { id } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { link, noFolder } from '../../../system/contract/errors.ts';
import type { Files } from '../../../system/contract/files.ts';
import { unremoved } from '../../contract/uninstall.ts';

// value: where macOS keeps what the window of the app stores and caches, by its path from the home: the app's own id
// names each folder, so another program's or another channel's lies beside it and is never reached.
export const windowed: readonly string[] = [`Library/WebKit/${id}`, `Library/Caches/${id}`];

// value: where macOS keeps the preferences of the app, the frame of its window among them: a file of the app's own id.
export const preferred = `Library/Preferences/${id}.plist`;

// value: whether an error is a failure of one of these codes, found along its chain of causes.
export function is(error: unknown, ...codes: readonly string[]): boolean {
    const code = held(error)?.mode.code;
    return code !== undefined && codes.includes(code);
}

function escaped(name: string): string {
    return name.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

// value: a folder the door discards, renamed beside itself under 8 random bytes, which a killed run leaves there.
export function discarding(name: string): RegExp {
    return new RegExp(`^\\.${escaped(name)}\\.spwn-[0-9a-f]{16}$`, 'u');
}

// invariant: a name is there when its folder lists it, whatever it is, a link included; a folder that cannot be read
// for any cause but its absence is taken for one that holds it, since saying a place left that is not there harms
// nobody and staying silent about one that is could.
export async function there(context: Context, files: Files, path: string): Promise<boolean> {
    const at = path.lastIndexOf('/');
    try {
        const names = await files.list(context, at === -1 ? '.' : path.slice(0, at));
        return names.includes(path.slice(at + 1));
    } catch (error) {
        return !is(error, noFolder.code);
    }
}

// value: the refusal of a folder a link stands at or on the way to; none when it is reached by its own name, or absent.
export async function led(context: Context, files: Files, folder: string): Promise<unknown> {
    try {
        await files.list(context, folder);
    } catch (error) {
        if (is(error, link.code)) {
            return error;
        }
    }
    return undefined;
}

// invariant: the home and the folder of the apps are each reached only when its own name is no link: the folder that
// holds it lists it, and a listing refuses a link; the door on a root follows one, so the check is made beside it.
export async function plain(
    context: Context,
    parent: Files | undefined,
    path: string,
): Promise<void> {
    if (parent === undefined) {
        return;
    }
    try {
        await parent.list(context, path.slice(path.lastIndexOf('/') + 1));
    } catch (error) {
        if (is(error, link.code)) {
            throw unremoved.because(path, error);
        }
    }
}
