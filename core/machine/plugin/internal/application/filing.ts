import { createHash } from 'node:crypto';

import type { Step } from '../../../../kernel/step/step.ts';
import type { File, Manifest } from '../../../../plugin/manifest.ts';
import { plain, replacing, says } from '../domain/agented.ts';
import type { Given, Owner } from '../domain/agented.ts';
import {
    blockable,
    blockIn,
    loadedAt,
    loads,
    markRead,
    marks,
    markWords,
    pluginNamed,
    textOf,
} from '../domain/filed.ts';
import type { Kind, Mark, Whole } from '../domain/filed.ts';
import { blocksFile, placesFile, unblocksFile, unplacesFile } from '../domain/placed.ts';
import { climbs } from '../domain/written.ts';
import type { Home, Seen } from './agentry.ts';

function sha(text: string | Uint8Array): string {
    return createHash('sha256').update(text).digest('hex');
}

// value: the path of a mark from `$HOME`, named by the sha256 of what it marks, never by a path.
export function markAt(kind: Kind, plugin: string, rel: string): string {
    return `${marks}/${sha(markWords(kind, plugin, rel)).slice(0, 32)}`;
}

// value: the sha256 of a block's lines as the machine sums them: each line with its line end.
function bodySum(body: readonly string[]): string {
    return sha(`${body.join('\n')}\n`);
}

// value: one file of a plugin as a plan places it: the file, its text, and the paths it reads and writes.
type Wanted =
    | {
          readonly way: 'block';
          readonly whole: Whole;
          readonly into: string;
          readonly body: readonly string[];
          readonly mark: string;
      }
    | { readonly way: 'merge'; readonly file: File; readonly into: string }
    | { readonly way: 'whole'; readonly whole: Whole };

function wholeOf(rel: string, mode: string, text: string): Whole {
    return { holds: sha(text), mark: markAt('file', '', rel), mode, rel, text };
}

function wantedOf(plugin: string, manifest: Pick<Manifest, 'contents' | 'files'>): Wanted[] {
    const wanted: Wanted[] = [];
    for (const [at, file] of (manifest.files ?? []).entries()) {
        const text = textOf(manifest.contents?.[at] ?? new Uint8Array());
        const into = file['include-in'];
        if (file['merge-into'] !== undefined) {
            wanted.push({ file, into: file['merge-into'], way: 'merge' });
        } else if (text !== undefined && file.to !== undefined) {
            wanted.push({
                way: 'whole',
                whole: wholeOf(file.to.slice(2), file.mode ?? '0644', text),
            });
        } else if (text !== undefined && into !== undefined && blockable(into)) {
            const rel = loadedAt(plugin, file.from);
            wanted.push({
                body: loads(into, rel),
                into,
                mark: markAt('block', plugin, into.slice(2)),
                way: 'block',
                whole: wholeOf(rel, '0600', text),
            });
        }
    }
    return wanted;
}

// value: every path of the home a plan of these plugins reads for their files: each place a file lands or is loaded
// from, each of the owner's files a block is kept in, and every mark of Spwn's, so what an earlier file of a plugin
// placed is found whatever its file holds now, and with no file at all.
export function filePaths(
    plugins: readonly {
        readonly name: string;
        readonly manifest: Pick<Manifest, 'contents' | 'files'>;
    }[],
): readonly string[] {
    const paths = plugins.flatMap((one) =>
        wantedOf(one.name, one.manifest).flatMap((wanted) => {
            if (wanted.way === 'merge') {
                return [];
            }
            return wanted.way === 'whole'
                ? [wanted.whole.rel]
                : [wanted.whole.rel, wanted.into.slice(2)];
        }),
    );
    return [...paths, `${marks}/*`];
}

// invariant: a mark counts only where the home holds it under the very name its words give, for a path from the home
// that climbs nowhere: a file put in the folder of the marks under any other name is nobody's, and nothing is written
// or removed by it.
function marksOf(home: Home): readonly Mark[] {
    const found: Mark[] = [];
    for (const [path, seen] of home.at) {
        const mark =
            seen.kind === 'file' && path.startsWith(`${marks}/`) ? markRead(seen.text) : undefined;
        const climbing = mark?.rel.startsWith('/') === true || mark?.rel.split('/').some(climbs);
        if (
            mark !== undefined &&
            climbing !== true &&
            path === markAt(mark.kind, mark.plugin, mark.rel)
        ) {
            found.push(mark);
        }
    }
    return found;
}

function isBlock(mark: Mark): boolean {
    return mark.kind !== 'file';
}

const none: Seen = { kind: 'none', text: '' };

// invariant: a whole file is placed where nothing is. Where a file is, it is written over only when a mark says Spwn
// placed it and its bytes are still the ones the mark names; then nothing is planned when they are the bytes wanted
// from this plugin and this sum, and otherwise it is placed again, a change of what Spwn placed, marked so. A file with
// no mark, or edited since, is the owner's: left, and the plan says so. A folder there is left too.
function wholeSteps(owner: Owner, whole: Whole, home: Home, found: readonly Mark[]): Given[] {
    const seen = home.at.get(whole.rel) ?? none;
    const mark = found.find((one) => one.kind === 'file' && one.rel === whole.rel);
    if (seen.kind === 'none') {
        return [plain(placesFile(owner, whole, ''))];
    }
    if (seen.kind === 'dir') {
        return [plain(says(owner.plugin, `~/${whole.rel} is a folder: its file is not placed`))];
    }
    if (mark === undefined) {
        return [
            plain(
                says(
                    owner.plugin,
                    `~/${whole.rel} is the owner's, with no mark of Spwn's: its file is not placed`,
                ),
            ),
        ];
    }
    if (sha(seen.text) !== mark.holds) {
        return [
            plain(
                says(
                    owner.plugin,
                    `~/${whole.rel} was edited since Spwn placed it: it is the owner's now, and its file is not placed`,
                ),
            ),
        ];
    }
    const same =
        mark.holds === whole.holds && mark.plugin === owner.plugin && mark.sum === owner.sum;
    return same
        ? []
        : [{ changed: whole.holds, step: replacing(placesFile(owner, whole, mark.holds)) }];
}

// invariant: a block is written where the owner's file holds none and no mark says Spwn wrote one. A block Spwn wrote
// that he took out is his choice and never written back; one he edited, or one with no mark of Spwn's, is his and
// left; markers that do not pair are damage, left and said. A block still as Spwn wrote it is written again only when
// its lines or its plugin's sum changed, a change of what Spwn placed, marked so.
function blockSteps(
    owner: Owner,
    wanted: Extract<Wanted, { way: 'block' }>,
    home: Home,
    found: readonly Mark[],
): Given[] {
    const { plugin } = owner;
    const rel = wanted.into.slice(2);
    const seen = home.at.get(rel) ?? none;
    const mark = found.find((one) => isBlock(one) && one.plugin === plugin && one.rel === rel);
    const written = (was: string): Step =>
        blocksFile(owner, { body: wanted.body, into: wanted.into, mark: wanted.mark, was });
    if (seen.kind === 'dir') {
        return [plain(says(plugin, `${wanted.into} is a folder: no block is kept in it`))];
    }
    const held = blockIn(seen.text, plugin);
    if (held.state === 'unpaired') {
        return [
            plain(
                says(
                    plugin,
                    `the markers of its block do not pair in ${wanted.into}: the file is left as it is until its owner mends or removes them`,
                ),
            ),
        ];
    }
    if (held.state === 'none') {
        return mark === undefined
            ? [plain(written(''))]
            : [
                  plain(
                      says(
                          plugin,
                          `its block was taken out of ${wanted.into} since Spwn wrote it: it is not written back`,
                      ),
                  ),
              ];
    }
    const now = bodySum(held.body);
    const asWritten = mark?.holds === now;
    if (now === bodySum(wanted.body) && (mark === undefined || mark.sum === owner.sum)) {
        return [];
    }
    return asWritten
        ? [{ changed: bodySum(wanted.body), step: replacing(written(now)) }]
        : [
              plain(
                  says(
                      plugin,
                      `its block in ${wanted.into} is not as Spwn wrote it: it is the owner's now, and left`,
                  ),
              ),
          ];
}

// value: the steps that take back what the marks given say Spwn placed, a block before the file it loads.
function takes(plugin: string, gone: readonly Mark[]): readonly Step[] {
    const blocks = gone.filter((one) => isBlock(one) && blockable(`~/${one.rel}`));
    const wholes = gone.filter((one) => one.kind === 'file');
    return [
        ...blocks.map((one) =>
            unblocksFile(plugin, `~/${one.rel}`, markAt(one.kind, plugin, one.rel)),
        ),
        ...wholes.map((one) => unplacesFile(plugin, one.rel, markAt('file', '', one.rel))),
    ];
}

// invariant: the files of a plugin go to the home of the machine's user, each the way its line says: whole; or
// loaded, the file placed in Spwn's own folder first and one block kept in the owner's file after it; a file merged
// into a JSON file is merged by nothing yet, and the plan says so. What Spwn placed of the plugin that its file no
// longer gives is taken back. A plugin whose name gives no path Spwn builds places nothing.
export function fileSteps(
    owner: Owner,
    manifest: Pick<Manifest, 'contents' | 'files'>,
    home: Home,
): readonly Given[] {
    const { plugin } = owner;
    const found = marksOf(home);
    const mine = found.filter((one) => one.plugin === plugin);
    if ((manifest.files ?? []).length === 0 && mine.length === 0) {
        return [];
    }
    if (!pluginNamed(plugin)) {
        return [plain(says(plugin, 'its name gives no folder of Spwn: its files are not placed'))];
    }
    const wanted = wantedOf(plugin, manifest);
    const kept = new Set<string>();
    const steps: Given[] = [];
    for (const one of wanted) {
        if (one.way === 'merge') {
            steps.push(
                plain(
                    says(
                        plugin,
                        `its file ${one.file.from} is merged into ${one.into} by nothing yet: the file is left as it is`,
                    ),
                ),
            );
        } else {
            kept.add(`file ${one.whole.rel}`);
            steps.push(...wholeSteps(owner, one.whole, home, found));
            if (one.way === 'block') {
                kept.add(`block ${one.into.slice(2)}`);
                steps.push(...blockSteps(owner, one, home, found));
            }
        }
    }
    const gone = mine.filter((one) => !kept.has(`${isBlock(one) ? 'block' : 'file'} ${one.rel}`));
    steps.push(...takes(plugin, gone).map((step): Given => ({ changed: owner.sum, step })));
    return steps;
}

// invariant: a plugin taken back takes back the files and the blocks its marks on the machine say Spwn placed of it,
// and nothing else; each step checks again, when it runs, that the mark names the plugin and that the bytes are still
// Spwn's.
export function fileRemovals(plugin: string, home: Home): readonly Step[] {
    return takes(
        plugin,
        marksOf(home).filter((one) => one.plugin === plugin),
    );
}
