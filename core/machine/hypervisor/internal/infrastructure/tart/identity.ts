import { createHash } from 'node:crypto';

import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { anImage, review } from '../../../contract/hypervisor.ts';
import type { Receipt } from '../../../contract/hypervisor.ts';

// invariant: a clone cannot inherit its source's permission. A fresh nonce lives beside Tart's configuration.
// Even a copied nonce does not authorize removal of another disk or guest folder.
export async function identity(
    context: Context,
    files: Files | undefined,
    name: string,
    issue: 'receipt' | boolean = false,
): Promise<string> {
    if (!files?.fileIdentity || !files.nonce || !anImage(name)) {
        return '';
    }
    const folder = `${machines}/vms/${name}`;
    const disk = await files.fileIdentity(context, `${folder}/disk.img`);
    const directory = await files.identity(context, folder);
    const marker = `${folder}/.spwn-guest`;
    if (issue !== false) {
        const seen = await files.read(context, marker, 64).then(
            (read) => read.seen,
            () => ({ there: false, sum: '' }),
        );
        const data = files.nonce();
        await files.write(context, marker, { data, mode: 0o600, seen });
        if (issue === 'receipt') {
            const sum = createHash('sha256').update(data).digest('hex');
            return [sum, directory.dev, directory.ino, disk.dev, disk.ino].join('/');
        }
    }
    const { bytes, seen } = await files.read(context, marker, 64);
    if (bytes.length !== 32 || !seen.sum) {
        return '';
    }
    return [seen.sum, directory.dev, directory.ino, disk.dev, disk.ino].join('/');
}

// invariant: never issue cleanup authority by marking a guest reached through a stale data root.
// On success the caller owns the descriptors, including while its context is cancelled.
export async function issued(
    context: Context,
    files: Files | undefined,
    root: string,
    name: string,
): Promise<Receipt> {
    if (!files?.holdFile || !anImage(name)) {
        throw review(name);
    }
    const held = await files
        .holdFile(context, root, `${machines}/vms/${name}/disk.img`)
        .catch((error: unknown) => {
            throw review(name, error);
        });
    try {
        const value = await identity(context, files, name, 'receipt');
        if (!value) {
            throw new Error('The image clone has no receipt.');
        }
        return { ...held, identity: value };
    } catch (error) {
        await held.release();
        throw review(name, error);
    }
}
