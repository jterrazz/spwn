import type { Files } from '../../__setup__/files.ts';
import { parkedStories, storiesParked } from './debts.ts';
import { lines } from './port.ts';

const passing = 'specs/stories/passing.txt';
const story = /^(?:app\/cli|extensions\/[^/]+)\/specs\/stories\/.*\.spec\.yaml$/u;

// value: the story files that count nowhere: neither passing nor parked. One whose every run says Spwn is
// not open counts as any other: it tells no command (`standsFor`), and it still has to run.
export function unselected(files: Files, tracked: readonly string[]): readonly string[] {
    const counted = new Set([...lines(files.read(passing) ?? ''), ...storiesParked(files)]);
    return tracked.filter((file) => story.test(file) && !counted.has(file));
}

// value: the folders that hold stories: the command line's, and each extension's own.
function storyFolders(files: Files): readonly string[] {
    const extensions = files.list('extensions').filter((entry) => entry.folder);
    return [
        'apps/cli/specs/stories',
        ...extensions.map((entry) => `packages/extensions/${entry.name}/specs/stories`),
    ];
}

// value: every story file below a folder as the tree holds it, a folder of fixtures left aside: what a story reads there
// is its ground, never a story.
function storiesBelow(files: Files, folder: string): readonly string[] {
    return files.list(folder).flatMap((entry) => {
        const path = `${folder}/${entry.name}`;
        if (entry.folder) {
            return entry.name === '__fixtures__' ? [] : storiesBelow(files, path);
        }
        return entry.name.endsWith('.spec.yaml') ? [path] : [];
    });
}

// invariant: `make test` and CI run the stories `specs/stories/passing.txt` lists and no other, so a story in
// neither list is run by nothing, red or green. Each is named with what settles it, read from the tree as it is written:
// a story nobody added to git yet is found too.
export function unlisted(files: Files): readonly string[] {
    const written = storyFolders(files).flatMap((folder) => storiesBelow(files, folder));
    return unselected(files, written).map(
        (file) =>
            `${file} is in neither ${passing} nor ${parkedStories}, so no run tells it: run it alone on Linux as docs/guides/test.md says, repair what is red, add its path to ${passing} and raise the floor of that list in specs/architecture/ceilings.txt`,
    );
}

// invariant: a story leaves the tree only with its line: one deleted, moved or renamed under its line is named, so
// neither list keeps the count of a story nobody runs.
export function gone(files: Files): readonly string[] {
    return [
        ...lines(files.read(passing) ?? '').map((file) => ({ file, list: passing })),
        ...[...storiesParked(files)].map((file) => ({ file, list: parkedStories })),
    ]
        .filter(({ file }) => files.read(file) === undefined)
        .map(
            ({ file, list }) =>
                `${list} lists ${file}, which is not in the tree: put the story back, or take the line away and say what it proved`,
        );
}
