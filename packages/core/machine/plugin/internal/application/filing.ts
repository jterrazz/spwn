import type { Step } from '../../../../kernel/step/step.ts';
import type { Manifest } from '../../../../plugin/manifest.ts';
import { isSaid, plain, replacing, says } from '../domain/agented.ts';
import type { Given, Owner } from '../domain/agented.ts';
import { blockable, blockIn, markRead, marks, pluginNamed } from '../domain/filed.ts';
import type { Mark, Whole } from '../domain/filed.ts';
import { merged as mergedInto } from '../domain/landed.ts';
import { blocksFile, placesFile, unblocksFile, unplacesFile } from '../domain/placed.ts';
import { climbs } from '../domain/written.ts';
import type { Home, Seen } from './agentry.ts';
import { mergeSteps, unmerges } from './joining.ts';
import type { Merges } from './joining.ts';
import { markAt, sha } from './marking.ts';
import { wantedOf } from './wanting.ts';
import type { Wanted } from './wanting.ts';

export { markAt } from './marking.ts';

// value: the sha256 of a block's lines as the machine sums them: each line with its line end.
export function bodySum(body: readonly string[]): string {
    return sha(`${body.join('\n')}\n`);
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
            switch (wanted.way) {
                case 'whole': {
                    return [wanted.whole.rel];
                }
                case 'merge': {
                    return [wanted.rel];
                }
                default: {
                    return [wanted.whole.rel, wanted.into.slice(2)];
                }
            }
        }),
    );
    return [...paths, ...takingPaths()];
}

// value: every mark of Spwn's, and each JSON file Spwn merges into, which a taking back reads.
export function takingPaths(): readonly string[] {
    return [`${marks}/*`, ...mergedInto.map((one) => one.slice(2))];
}

// invariant: a mark counts only where the home holds it under the very name its words give, for a path from the home
// that climbs nowhere: a file put in the folder of the marks under any other name is nobody's, and nothing is written
// or removed by it.
export function marksOf(home: Home): readonly Mark[] {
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
    return mark.kind === 'block' || mark.kind === 'block+nl';
}

// value: whether a mark says a whole file or a block.
function placed(mark: Mark): boolean {
    return mark.kind === 'file' || isBlock(mark);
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
        return [{ data: true, step: placesFile(owner, whole) }];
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
        : [
              {
                  changed: whole.holds,
                  data: true,
                  step: placesFile(owner, whole, { holds: mark.holds, text: seen.text }),
              },
          ];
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
// loaded, the file placed in Spwn's own folder first and one block kept in the owner's file after it. What Spwn placed
// of the plugin that its file no longer gives is taken back. A plugin whose name gives no path Spwn builds places
// nothing. A plugin of files alone keeps no record but its marks: where one of them says another sum than its file
// has now, its file changed since Spwn placed it, and every step of its plan is a change, a file or a block it adds
// as much as one it writes again, which runs only on the word given to the day's apply (`consented`).
export function fileSteps(
    owner: Owner,
    manifest: Pick<Manifest, 'contents' | 'files'>,
    home: Home,
    merges: Merges = new Map(),
): readonly Given[] {
    const { plugin } = owner;
    const found = marksOf(home);
    const mine = found.filter((one) => one.plugin === plugin && one.kind !== 'default');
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
            kept.add(`merge ${one.rel}`);
            steps.push(...mergeSteps(owner, one, { found, home, merges }));
            continue;
        }
        kept.add(`file ${one.whole.rel}`);
        steps.push(...wholeSteps(owner, one.whole, home, found));
        if (one.way === 'block') {
            kept.add(`block ${one.into.slice(2)}`);
            steps.push(...blockSteps(owner, one, home, found));
        }
    }
    const gone = mine.filter(
        (one) => placed(one) && !kept.has(`${isBlock(one) ? 'block' : 'file'} ${one.rel}`),
    );
    const unmerged = mine.filter((one) => one.kind === 'merge' && !kept.has(`merge ${one.rel}`));
    steps.push(
        ...[...takes(plugin, gone), ...unmerges(plugin, unmerged, home)].map((step): Given => ({
            changed: owner.sum,
            step,
        })),
    );
    const moved = mine.some((one) => one.kind !== 'default' && one.sum !== owner.sum);
    return moved
        ? steps.map((one) =>
              one.changed === undefined && !isSaid(one.step) ? { ...one, changed: owner.sum } : one,
          )
        : steps;
}

// invariant: a plugin taken back takes back the files and the blocks its marks on the machine say Spwn placed of it,
// and nothing else; each step checks again, when it runs, that the mark names the plugin and that the bytes are still
// Spwn's.
export function fileRemovals(plugin: string, home: Home): readonly Step[] {
    const mine = marksOf(home).filter((one) => one.plugin === plugin);
    return [
        ...takes(plugin, mine.filter(placed)),
        ...unmerges(
            plugin,
            mine.filter((one) => one.kind === 'merge'),
            home,
        ),
    ];
}
