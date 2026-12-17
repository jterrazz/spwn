import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { anImage } from '../../../contract/hypervisor.ts';

// invariant: a clone cannot inherit its source's permission. A fresh nonce lives beside Tart's configuration.
// Even a copied nonce does not authorize removal of another disk or guest folder.
export async function identity(
    context: Context,
    files: Files | undefined,
    name: string,
    issue = false,
): Promise<string> {
    if (!files?.fileIdentity || !files.nonce || !anImage(name)) {
        return '';
    }
    const folder = `${machines}/vms/${name}`;
    const disk = await files.fileIdentity(context, `${folder}/disk.img`);
    const directory = await files.identity(context, folder);
    const marker = `${folder}/.spwn-guest`;
    if (issue) {
        const seen = await files.read(context, marker, 64).then(
            (read) => read.seen,
            () => ({ there: false, sum: '' }),
        );
        await files.write(context, marker, {
            data: files.nonce(),
            mode: 0o600,
            seen,
        });
    }
    const { bytes, seen } = await files.read(context, marker, 64);
    if (bytes.length !== 32 || !seen.sum) {
        return '';
    }
    return [seen.sum, directory.dev, directory.ino, disk.dev, disk.ino].join('/');
}
