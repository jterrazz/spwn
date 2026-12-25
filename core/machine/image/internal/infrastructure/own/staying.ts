import { typed } from '../../../../../kernel/program/typed.ts';
import type { Download } from '../../../contract/documents.ts';

// value: what may hold the copy an image was fetched from: its folder, whether Spwn fetched it, the images and the
// builds made from it, and the machines that share its disk, as `holdersOf` says them.
export type Holds = {
    readonly folder: string;
    readonly machines: readonly string[] | undefined;
    readonly needs: readonly string[];
    readonly ours: boolean;
};

// value: why that copy stays and what frees it, as one clause; empty when nothing holds it.
// invariant: one Spwn is not proved to have fetched is never said freed by the deletion of a machine that shares it.
export function staysFor({ folder, machines, needs, ours }: Holds): string {
    if (needs.length > 0) {
        return `${needs.join(', ')} still ${needs.length === 1 ? 'needs' : 'need'} it`;
    }
    if (!ours) {
        return `Spwn did not fetch it, or cannot prove it did; to take it away, delete the folder ${folder}`;
    }
    if (machines === undefined) {
        return '';
    }
    return typed(
        machines.length === 0
            ? 'a machine may share its disk, and Spwn could not read which; `spwn storage free --folder images` tries again'
            : `${machines.join(', ')} may share its disk; once ${machines.length === 1 ? `${machines.join('')} is` : 'they are'} deleted, \`spwn storage free --folder images\` frees it`,
    );
}

// value: why a copy nothing holds is still there, once its image went.
export const unfreed = typed(
    'it could not be deleted now; `spwn storage show` says what holds it, and `spwn storage free --folder images` tries again',
);

// value: what the question of a delete says of that copy: that it goes with the image, or why it stays.
export function toldOf({ size, stays }: Download): string {
    const said = size === undefined ? 'whose size is not known' : `${(size / 1024).toFixed(1)} GB`;
    return stays === undefined
        ? `the copy downloaded for it goes too, ${said}`
        : `the copy downloaded for it stays, ${said}: ${stays}`;
}
