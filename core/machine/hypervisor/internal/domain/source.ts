import type { Share } from '../../contract/hypervisor.ts';
import { unshared } from '../../contract/modes.ts';

// value: an image of a registry named by its content: a repository, then `@sha256:` and the sixty-four small hex
// digits of its digest, and nothing a tag could move.
const pinnedSource =
    /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\.[a-z0-9-]+)*(?::[0-9]+)?(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)+@sha256:[0-9a-f]{64}$/u;

// value: whether a source names its image by its digest alone.
export function pinned(source: string): boolean {
    return pinnedSource.test(source);
}

// value: a tag a guest mounts a share by: small letters, digits and dashes.
const tagged = /^[a-z0-9][a-z0-9-]{0,62}$/u;

// value: whether a folder is written as Go's `filepath.Clean` would leave an absolute path other than the root: no
// empty, `.` or `..` step, and no slash at its end.
function clean(folder: string): boolean {
    const steps = folder.split('/').slice(1);
    return (
        folder.startsWith('/') &&
        folder !== '/' &&
        steps.every((step) => step !== '' && step !== '.' && step !== '..')
    );
}

// invariant: a share is handed to the hypervisor only when its folder is an absolute clean path other than the root,
// with no colon, no comma and no line, the words `tart` splits a share by, and its tag is a plain word; anything else is
// `unshared`, and the first such share is named.
export function shared(name: string, shares: readonly Share[]): void {
    for (const share of shares) {
        const { folder } = share;
        if (!clean(folder) || /[:,\n]/u.test(folder) || !tagged.test(share.tag)) {
            throw unshared.of(`${name}: ${folder}`);
        }
    }
}
