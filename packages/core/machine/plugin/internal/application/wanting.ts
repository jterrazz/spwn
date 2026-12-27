import type { File, Manifest } from '../../../../plugin/manifest.ts';
import { blockable, loadedAt, loads, textOf } from '../domain/filed.ts';
import type { Whole } from '../domain/filed.ts';
import { merged as mergedInto } from '../domain/landed.ts';
import type { Merged } from './joining.ts';
import { markAt, sha } from './marking.ts';

// value: one file of a plugin as a plan places it: the file, its text, and the paths it reads and writes.
export type Wanted =
    | Merged
    | {
          readonly way: 'block';
          readonly whole: Whole;
          readonly into: string;
          readonly body: readonly string[];
          readonly mark: string;
      }
    | { readonly way: 'whole'; readonly whole: Whole };

function wholeOf(rel: string, mode: string, text: string): Whole {
    return { holds: sha(text), mark: markAt('file', '', rel), mode, rel, text };
}

// value: how one file of a plugin lands, none for a file that is no text or names no place Spwn writes.
function wantedOne(plugin: string, file: File, text: string | undefined): undefined | Wanted {
    const into = file['include-in'];
    const merged = file['merge-into'];
    if (text === undefined) {
        return undefined;
    }
    if (merged !== undefined) {
        const rel = merged.slice(2);
        return mergedInto.includes(merged)
            ? { mark: markAt('merge', plugin, rel), rel, text, way: 'merge' }
            : undefined;
    }
    if (file.to !== undefined) {
        return { way: 'whole', whole: wholeOf(file.to.slice(2), file.mode ?? '0644', text) };
    }
    if (into === undefined || !blockable(into)) {
        return undefined;
    }
    const rel = loadedAt(plugin, file.from);
    return {
        body: loads(into, rel),
        into,
        mark: markAt('block', plugin, into.slice(2)),
        way: 'block',
        whole: wholeOf(rel, '0600', text),
    };
}

export function wantedOf(plugin: string, manifest: Pick<Manifest, 'contents' | 'files'>): Wanted[] {
    return (manifest.files ?? []).flatMap((file, at) => {
        const one = wantedOne(plugin, file, textOf(manifest.contents?.[at] ?? new Uint8Array()));
        return one === undefined ? [] : [one];
    });
}
