import type { Judge } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Following } from '@spwn/primitives/library';
import { isAbsolute, normalize } from 'node:path';

// value: the machines that follow a file, a file named by its path given as the disk names it, so every spelling of one
// path, and every link to it, is the same file. One that is not there keeps its own words, set straight.
export function straightened(
    following: Following | undefined,
    judge: Judge | undefined,
): { readonly following?: Following } {
    if (following === undefined) {
        return {};
    }
    const real = async (file: string): Promise<string> =>
        (await judge?.real(file).catch(() => undefined)) ?? normalize(file);
    return {
        following: async (context) => {
            const all = await following(context);
            return await Promise.all(
                all.map(async (one) =>
                    isAbsolute(one.file) ? { ...one, file: await real(one.file) } : one,
                ),
            );
        },
    };
}

// value: the machines that follow a file of one source.
export function followersBy(following: Following | undefined) {
    return async (context: Context, source: string): Promise<readonly string[]> => {
        const all = (await following?.(context)) ?? [];
        return all.flatMap(({ file, machine }) =>
            file.startsWith(`@${source}/`) ? [machine] : [],
        );
    };
}
