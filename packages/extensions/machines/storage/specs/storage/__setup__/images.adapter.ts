import type { Images as Gateway } from '../../../internal/application/gateway/images.ts';

// value: a place held in memory: the sizes of the images each folder keeps. Broken makes it unreadable.
export class Images implements Gateway {
    readonly #folders: Readonly<Record<string, readonly number[]>>;
    readonly #broken: boolean;

    constructor(given: {
        readonly folders?: Readonly<Record<string, readonly number[]>>;
        readonly broken?: boolean;
    }) {
        this.#folders = given.folders ?? {};
        this.#broken = given.broken ?? false;
    }

    readonly kept = async (_context: unknown, folder: string): Promise<number> => {
        if (this.#broken) {
            throw new Error('the folder of images is closed');
        }
        return await Promise.resolve(
            (this.#folders[folder] ?? []).reduce((sum, size) => sum + size, 0),
        );
    };
}
