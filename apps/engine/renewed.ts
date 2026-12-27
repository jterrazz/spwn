import type { Signatures } from '@spwn/core/engine/system';
import type { Stat } from '@spwn/core/engine/system/contract';
import type { Context } from '@spwn/core/kernel/confirmation/context';

// value: the status this program ends with to have the app that holds it open again from the program that replaced it
// (`apps/desktop/native/src/engine_child.rs`, `RENEW`).
export const renewal = 88;

// value: what the system answers of a path, or the number of its refusal.
export type Stated = (
    path: string,
) => Promise<{ readonly errno: number } | { readonly value: Stat }>;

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

// value: the program that runs, and a path of this computer stated with no link followed.
type Kernel = {
    readonly boot: { readonly lstat: Stated };
    readonly self: { readonly executable: string };
};

// invariant: why the app of the engine that runs cannot open as it lies; empty when it can. The way to it is held
// to what the app holds it to (`engine_child.rs`, `walked`): no link, and nothing others can write. Then the seal of the
// bundle is verified, which covers each of its files, so one half copied is never taken for whole.
export function unfitting(
    { boot, self }: Kernel,
    signatures: Pick<Signatures, 'identifier'>,
): (context: Context) => Promise<string> {
    const names = self.executable.split('/');
    const way = names.map((_, at) => names.slice(0, at + 1).join('/') || '/');
    const bundle = way.at(-5) ?? '';
    return async (context) => {
        for (const path of way) {
            const told = await boot.lstat(path);
            if (!('value' in told)) {
                return `${path} cannot be read`;
            }
            if (told.value.kind === 'link') {
                return `${path} is a link`;
            }
            if (Math.floor(told.value.mode / 0o2) % 2 === 1) {
                return `others can write ${path}`;
            }
        }
        try {
            await signatures.identifier(context, bundle);
        } catch {
            return `macOS cannot verify ${bundle}`;
        }
        return '';
    };
}
