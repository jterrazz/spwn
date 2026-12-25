import type { Files } from '../../../../../engine/system/contract/files.ts';
import { leaf, machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { pinned } from '../../../contract/pinned.ts';
import type { Pulled, Pulls } from '../../../contract/pulls.ts';
import type { Runs } from './run.ts';
import { absent, nothing } from './said.ts';
import { cachedIn, listed, sharersOf, takenBy } from './system.ts';

const marker = '.spwn-fetched';

// value: the folder `tart` keeps an image of a registry in, one per digest.
export function folder(source: string): string {
    return `${machines}/cache/OCIs/${source.replace('@', '/')}`;
}

// value: the images fetched, and the mark a fetch leaves on the one it brought.
export type Fetched = Pulls & {
    readonly mark: (context: Context, source: string) => Promise<void>;
};

class UsedError extends Error {
    override readonly name = 'UsedError';
}

async function markedIn(door: Files | undefined, context: Context, source: string) {
    try {
        const names = await door?.list(context, folder(source));
        return names?.includes(marker) === true;
    } catch (error) {
        if (absent(error)) {
            return false;
        }
        throw error;
    }
}

// value: what an image takes, and the guests that share its disk, each left out when it cannot be read.
async function diskOf(
    context: Context,
    files: Files | undefined,
    { guests, source }: { readonly guests: readonly string[]; readonly source: string },
): Promise<Pick<Pulled, 'guests' | 'taken'>> {
    const taken = await takenBy(context, files, folder(source));
    const sharers = await sharersOf(context, files, { folder: folder(source), guests });
    return {
        ...(sharers === undefined ? {} : { guests: sharers }),
        ...(taken === undefined ? {} : { taken }),
    };
}

// invariant: whose an image is lives in its own folder, as a mark written once the very run Spwn started had pulled
// it. An image that was there before, which may be the owner's, never takes one, and one pulled again by hand has none.
export function pullsIn(files: () => Files | undefined, runs: Runs): Fetched {
    const told = async (context: Context): Promise<string> => {
        const ran = await runs.ask(context, '', ['list', '--format', 'json']);
        return ran.output;
    };
    const named = async (context: Context) => cachedIn(await told(context));
    // invariant: a tag beside it is someone's own way to it, which Spwn never makes, so its image is not Spwn's.
    const mine = async (context: Context, names: readonly string[], source: string) => {
        const [repository = ''] = source.split('@');
        const tagged = names.some((name) => name.startsWith(`${repository}:`));
        return names.includes(source) && !tagged && (await markedIn(files(), context, source));
    };
    const list: Pulls['list'] = async (context) => {
        const output = await told(context);
        const names = cachedIn(output);
        const guests = listed(output).map((one) => one.name);
        const found: Pulled[] = [];
        for (const source of names.filter((name) => pinned(name))) {
            const ours = await mine(context, names, source);
            const at = `~/.local/share/${leaf}/${folder(source)}`;
            const disk = await diskOf(context, files(), { guests, source });
            found.push({ folder: at, ours, source, ...disk });
        }
        return found;
    };
    return {
        // invariant: its use, its tags and its mark are read again once nothing is left to do but delete it.
        free: async (context, source, unused) => {
            if (!(await mine(context, await named(context), source))) {
                return false;
            }
            try {
                await runs.ask(context, source, ['delete', source], async () => {
                    if (!(await unused()) || !(await mine(context, await named(context), source))) {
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
