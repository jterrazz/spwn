import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { pinned } from '../../../contract/pinned.ts';
import type { Pulled, Pulls } from '../../../contract/pulls.ts';
import type { Runs } from './run.ts';
import { absent, nothing } from './said.ts';
import { cachedIn, takenBy } from './system.ts';

const marker = '.spwn-fetched';

// value: the folder `tart` keeps an image of a registry in, one per digest.
function folder(source: string): string {
    return `${machines}/cache/OCIs/${source.replace('@', '/')}`;
}

// value: the images fetched, and the mark a fetch leaves on the one it brought.
export type Fetched = Pulls & {
    readonly mark: (context: Context, source: string) => Promise<void>;
};

class UsedError extends Error {
    override readonly name = 'UsedError';
}

// invariant: whose an image is lives in its own folder, as a mark written once the very run Spwn started had pulled
// it. An image that was there before, which may be the owner's, never takes one, and one pulled again by hand has none.
export function pullsIn(files: () => Files | undefined, runs: Runs): Fetched {
    const marked = async (context: Context, source: string): Promise<boolean> => {
        try {
            const names = await files()?.list(context, folder(source));
            return names?.includes(marker) === true;
        } catch (error) {
            if (absent(error)) {
                return false;
            }
            throw error;
        }
    };
    const list: Pulls['list'] = async (context) => {
        const ran = await runs.ask(context, '', ['list', '--format', 'json']);
        const names = cachedIn(ran.output);
        const found: Pulled[] = [];
        for (const source of names.filter((name) => pinned(name))) {
            const [repository = ''] = source.split('@');
            const tagged = names.some((name) => name.startsWith(`${repository}:`));
            const taken = await takenBy(context, files(), folder(source));
            const ours = !tagged && (await marked(context, source));
            found.push({ ours, source, ...(taken === undefined ? {} : { taken }) });
        }
        return found;
    };
    return {
        // invariant: a tag beside it is someone's own way to it, which Spwn never makes, so its image is not freed.
        free: async (context, source, unused) => {
            const kept = await list(context);
            if (!kept.some((one) => one.source === source && one.ours)) {
                return false;
            }
            try {
                await runs.ask(context, source, ['delete', source], async () => {
                    if (!(await unused()) || !(await marked(context, source))) {
                        throw new UsedError(source);
                    }
                });
            } catch (error) {
                if (error instanceof UsedError) {
                    return false;
                }
                throw error;
            }
            return true;
        },
        list,
        // invariant: an image whose mark cannot be written stays one nobody can tell the owner of, and its fetch stands.
        mark: async (context, source) => {
            const door = files();
            if (door?.nonce === undefined) {
                return;
            }
            const put = { data: door.nonce(), mode: 0o600, seen: nothing };
            await door.write(context, `${folder(source)}/${marker}`, put).catch(() => undefined);
        },
    };
}
