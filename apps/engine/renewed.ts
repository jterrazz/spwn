import type { Stat } from '@spwn/core/engine/system/contract';

// value: the status this program ends with to have the app that holds it open again from the program that replaced it
// (`apps/desktop/native/src/engine_child.rs`, `RENEW`).
export const renewal = 88;

type Stated = (path: string) => Promise<{ readonly errno: number } | { readonly value: Stat }>;

// invariant: this program was replaced once another file lies at its path than the one it started from, by its device,
// its inode or its size. A path that holds none, or cannot be read, offers nothing to open.
export async function replacedSince(stat: Stated, path: string): Promise<() => Promise<boolean>> {
    const own = await stat(path);
    return async () => {
        const now = await stat(path);
        return (
            'value' in own &&
            'value' in now &&
            (now.value.dev !== own.value.dev ||
                now.value.ino !== own.value.ino ||
                now.value.size !== own.value.size)
        );
    };
}
