import type { Judge } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { Lookout } from '@spwn/core/kernel/confirmation/lookout';
import { join } from 'node:path';

// value: how many files and folders one look stands before at most, so a folder nobody meant is never walked for ever.
const most = 10_000;

// value: what a look needs: what stands at a path and the names under a folder, starting no program; and the folders
// to look at, each by its path, those of the kinds of the Library in the owner's files and in every folder he opened.
export type Looking = {
    readonly at: (context: Context) => Promise<readonly string[]>;
    readonly judge: Pick<Judge, 'names' | 'stand'>;
};

// value: what a look saw, which changes when a file is written, made, taken away or given other rights: when the last
// of them was written, in milliseconds, then the sum of all of it. No link is followed, and no file is opened.
async function seen({ at, judge }: Looking, context: Context): Promise<string> {
    const waiting = [...(await at(context))];
    const lines: string[] = [];
    let latest = 0;
    for (let path = waiting.shift(); path !== undefined; path = waiting.shift()) {
        if (lines.length >= most || context.signal.aborted) {
            break;
        }
        const stand = await judge.stand(path);
        if (stand === undefined) {
            continue;
        }
        const { kind, mode, mtime, size, uid } = stand;
        latest = Math.max(latest, mtime);
        lines.push([path, kind, mode, mtime, size, uid].join(' '));
        if (kind === 'folder') {
            for (const name of (await judge.names(path)) ?? []) {
                waiting.push(join(path, name));
            }
        }
    }
    return `${String(latest)} ${Bun.hash(lines.join('\n')).toString(16)}`;
}

function isNewer(saw: string, until: number): boolean {
    return Number(saw.split(' ', 1)[0]) > until;
}

// invariant: one loop looks for every page that shows the Library, whoever watches, and none looks when nobody does.
export function lookoutOn(looking: Looking): Lookout {
    return new Lookout(
        async (context) => await seen(looking, context),
        () => undefined,
        {
            newer: isNewer,
        },
    );
}
