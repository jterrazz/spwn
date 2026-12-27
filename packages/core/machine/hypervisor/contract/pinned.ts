// value: an image of a registry named by its content: a repository, then `@sha256:` and the sixty-four small hex
// digits of its digest, and nothing a tag could move.
const pinnedSource =
    /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\.[a-z0-9-]+)*(?::[0-9]+)?(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)+@sha256:[0-9a-f]{64}$/u;

// value: whether a source names its image by its digest alone.
export function pinned(source: string): boolean {
    return pinnedSource.test(source);
}
