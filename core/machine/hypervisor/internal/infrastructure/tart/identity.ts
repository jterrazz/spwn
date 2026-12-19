import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { anImage } from '../../../contract/hypervisor.ts';
import { ChangedError } from '../../application/expected.ts';
import type { Check } from './run.ts';
import { nothing } from './said.ts';

const folderOf = (name: string): string => `${machines}/vms/${name}`;

type Location = { readonly directory: string; readonly disk: string };

export async function location(
    context: Context,
    files: Files | undefined,
    name: string,
): Promise<Location> {
    if (!files?.fileIdentity || !anImage(name)) {
        throw new ChangedError(name);
    }
    const folder = folderOf(name);
    const directory = await files.identity(context, folder);
    const disk = await files.fileIdentity(context, `${folder}/disk.img`);
    return {
        directory: [directory.dev, directory.ino].join('/'),
        disk: [disk.dev, disk.ino].join('/'),
    };
}

// invariant: the marker must still belong to the same folder and disk after the read.
// A new clone accepts no prior marker, even one the source itself owned.
export async function identity(
    context: Context,
    files: Files | undefined,
    name: string,
    issue: boolean | readonly Location[] = false,
): Promise<string> {
    if (!files?.fileIdentity || !files.nonce || !anImage(name)) {
        return '';
    }
    const before = await location(context, files, name);
    const marker = `${folderOf(name)}/.spwn-guest`;
    const nonce = issue === false ? undefined : files.nonce();
    if (nonce !== undefined) {
        if (
            typeof issue !== 'boolean' &&
            issue.some((one) => one.directory === before.directory || one.disk === before.disk)
        ) {
            throw new ChangedError(name);
        }
        const seen =
            issue === true
                ? await files.read(context, marker, 64).then(
                      (read) => read.seen,
                      () => nothing,
                  )
                : nothing;
        await files.write(context, marker, { data: nonce, mode: 0o600, seen });
    }
    return await confirmed(context, files, name, { nonce, before });
}

async function confirmed(
    context: Context,
    files: Files,
    name: string,
    check: { nonce: Uint8Array | undefined; before: Location },
): Promise<string> {
    const { nonce, before } = check;
    const marker = `${folderOf(name)}/.spwn-guest`;
    const { bytes, seen } = await files.read(context, marker, 64);
    if (
        bytes.length !== 32 ||
        !seen.sum ||
        !seen.there ||
        (nonce && !bytes.every((byte, i) => nonce[i] === byte))
    ) {
        return '';
    }
    const after = await location(context, files, name);
    if (before.directory !== after.directory || before.disk !== after.disk) {
        return '';
    }
    return [seen.sum, before.directory, before.disk].join('/');
}

// invariant: this check runs after executable verification and before the runner is called.
// A detached run still observes the caller's cancellation until dispatch.
export function guard(
    context: Context,
    files: Files | undefined,
    name: string,
    expected?: string,
): Check | undefined {
    if (expected === undefined) {
        return undefined;
    }
    return async () => {
        if (
            !expected ||
            (await identity(context, files, name).catch(() => '')) !== expected ||
            context.signal.aborted
        ) {
            throw new ChangedError(name);
        }
    };
}
