import type { Step } from '../../../../kernel/step/step.ts';
import { plain, says } from '../domain/agented.ts';
import type { Given, Owner } from '../domain/agented.ts';
import type { Mark } from '../domain/filed.ts';
import { mergesFile, unmergesFile } from '../domain/joined.ts';
import { addedText, additions, holds, merged, objectOf, without } from '../domain/merging.ts';
import type { Added } from '../domain/merging.ts';
import type { Home, Seen } from './agentry.ts';
import { markAt, sha } from './marking.ts';

// value: one file of a plugin a plan merges into a JSON file of the owner's: the path from `$HOME`, the plugin's text,
// and the path of its mark.
export type Merged = {
    readonly way: 'merge';
    readonly rel: string;
    readonly text: string;
    readonly mark: string;
};

const none: Seen = { kind: 'none', text: '' };

// value: the entries a mark of a merge says Spwn added, none for a mark that says none it can read.
function recorded(mark: Mark | undefined): readonly Added[] {
    const [line = ''] = (mark?.more ?? '').split('\n');
    try {
        const value: unknown = JSON.parse(line);
        return Array.isArray(value) ? value.filter(isAdded) : [];
    } catch {
        return [];
    }
}

function isAdded(value: unknown): value is Added {
    if (typeof value !== 'object' || value === null || !('path' in value)) {
        return false;
    }
    const { path } = value;
    return (
        Array.isArray(path) &&
        path.length > 0 &&
        path.every((one) => typeof one === 'string') &&
        ('item' in value || 'value' in value)
    );
}

// value: whether an entry Spwn added and he took out covers an entry a merge would add now: the same entry of an
// array, or anything at or below a key whose value he took over.
function covers(out: Added, one: Added): boolean {
    if ('item' in out) {
        return addedText(out) === addedText(one);
    }
    return out.path.every((key, at) => one.path[at] === key);
}

function texts(list: readonly Added[]): ReadonlySet<string> {
    return new Set(list.map(addedText));
}

function outside(list: readonly Added[], of: ReadonlySet<string>): readonly Added[] {
    return list.filter((one) => !of.has(addedText(one)));
}

// value: the lines of a mark of a merge: its first, then the entries Spwn added as one line of JSON.
function mergeRecord(owner: Owner, rel: string, added: readonly Added[]): string {
    const listed = JSON.stringify(added);
    return `${owner.plugin} ${owner.sum} ${sha(listed)} merge ${rel}\n${listed}`;
}

// value: the files of the owner's that merges earlier in the plan leave, by path from `$HOME`, as their steps write them.
export type Merges = Map<string, Seen>;

// invariant: a plugin's JSON file is merged into the owner's by entries (`additions`): what his file lacks is added,
// and nothing of his is changed. Several plugins of one plan merge into one file in turn: each reads it as the merges
// before it in the plan leave it (`merges`), so the entries another plugin adds are that plugin's, never in this one's
// mark, and each step holds the file only to its own entries. Entries Spwn added before and the plugin still gives stay where they are; those it no
// longer gives are taken out, each only while it is as Spwn added it. An entry Spwn added that he took out since is
// his choice: never added back while the mark remembers it. A file of his that is no JSON object, or a folder, is left,
// and the plan says so; so is a file of the plugin that is no JSON object, and a machine with no `jq`.
export function mergeSteps(
    owner: Owner,
    wanted: Merged,
    plan: { readonly home: Home; readonly found: readonly Mark[]; readonly merges: Merges },
): Given[] {
    const { plugin } = owner;
    const { found, home, merges } = plan;
    const read = readOf(wanted, merges.get(wanted.rel) ?? home.at.get(wanted.rel) ?? none);
    if (typeof read === 'string') {
        return [plain(says(plugin, read))];
    }
    const mark = found.find(
        (one) => one.kind === 'merge' && one.plugin === plugin && one.rel === wanted.rel,
    );
    const counted = countedOf(read, recorded(mark));
    const moves = counted.gone.length + counted.added.length;
    if (
        mark === undefined
            ? counted.record.length === 0
            : moves === 0 && mark.sum === owner.sum && counted.same
    ) {
        return [];
    }
    if (!home.jq && moves > 0) {
        return [
            plain(
                says(
                    plugin,
                    `the machine has no \`jq\`, which merges into ~/${wanted.rel}: a plugin that provides \`jq\` brings it`,
                ),
            ),
        ];
    }
    const step = mergesFile(owner, {
        added: counted.added,
        gone: counted.gone,
        mark: wanted.mark,
        rel: wanted.rel,
        record: mergeRecord(owner, wanted.rel, counted.record),
    });
    merges.set(wanted.rel, {
        kind: 'file',
        text: JSON.stringify(merged(read.his, counted.gone, counted.added)),
    });
    return mark === undefined
        ? [{ step }]
        : [{ changed: sha(JSON.stringify(counted.record)), step }];
}

// value: the two objects a merge reads; or the sentence that says why nothing is merged.
type Read = {
    readonly ours: Readonly<Record<string, unknown>>;
    readonly his: Readonly<Record<string, unknown>>;
};

function readOf(wanted: Merged, seen: Seen): Read | string {
    const ours = objectOf(wanted.text);
    if (ours === undefined) {
        return `its file merged into ~/${wanted.rel} is no JSON object: nothing is merged`;
    }
    if (seen.kind === 'dir') {
        return `~/${wanted.rel} is a folder: nothing is merged into it`;
    }
    const his = objectOf(seen.kind === 'file' ? seen.text : '');
    return his === undefined
        ? `~/${wanted.rel} is no JSON object Spwn can read: it is left, and nothing is merged into it`
        : { his, ours };
}

// value: what a merge takes out and adds, what its mark says after it, and whether that is what the mark says now.
function countedOf(
    read: Read,
    before: readonly Added[],
): {
    readonly gone: readonly Added[];
    readonly added: readonly Added[];
    readonly record: readonly Added[];
    readonly same: boolean;
} {
    const { his, ours } = read;
    const present = before.filter((one) => holds(his, one));
    const takenOut = before.filter((one) => !holds(his, one));
    const would = additions(without(his, present), ours);
    const desired = would.filter((one) => !takenOut.some((out) => covers(out, one)));
    const record = [...desired, ...takenOut.filter((out) => holds(ours, out))];
    return {
        added: outside(desired, texts(present)),
        gone: outside(present, texts(desired)),
        record,
        same: record.map(addedText).join('\n') === before.map(addedText).join('\n'),
    };
}

// value: the steps that take back what marks of merges given say Spwn added, each held to those entries alone.
export function unmerges(plugin: string, gone: readonly Mark[], home: Home): readonly Step[] {
    return gone.map((mark) => {
        const seen = home.at.get(mark.rel) ?? none;
        const his = seen.kind === 'file' ? objectOf(seen.text) : undefined;
        return unmergesFile(plugin, {
            gone: his === undefined ? [] : recorded(mark).filter((one) => holds(his, one)),
            mark: markAt('merge', plugin, mark.rel),
            rel: mark.rel,
        });
    });
}
