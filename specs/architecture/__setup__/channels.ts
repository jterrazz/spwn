import { placeOf } from '../../../core/kernel/configuration/place.ts';
import { channelOf, channels } from '../../../core/kernel/program/channels.ts';
import type { Channel } from '../../../core/kernel/program/channels.ts';
import { folder } from '../../../core/kernel/program/typed.ts';
import type { Files } from '../../__setup__/files.ts';

// value: the file of the files that still name a channel outside its table, one line `<path> <lot>` each, the lot the
// one that draws the name from the table instead; the list only falls. And the table itself.
export const owedFile = 'specs/architecture/channels/owed.txt';
export const table = 'core/kernel/program/channels.ts';

// value: the one script fetched alone, with no program beside it to ask its channel: it writes one channel's words, which
// the suite holds to the table instead.
export const installer = 'scripts/install/install.sh';

// value: the word the product is named by, which is the release's leaf and app too, and so is said everywhere; a
// channel is named by its other words, and the release's leaf by the folders it names.
const product = /^spwn$/iu;

// value: the identifier the next channel's bundle had before its id came from the table, retired with the bundle.
export const retired = ['com', 'jterrazz', 'spwn', 'next'].join('.');

// value: the roots of a home a channel's leaf names a folder or a command under.
const roots = ['.config', '.local/state', '.local/share', '.cache', '.local/bin'];

// value: the kinds of file the suite reads, which every language of the tree writes a name in, and the files that name
// what a build makes: the Makefile, the property lists and manifests of the native parts, the pages a window loads and
// the product's own declaration.
const read = /\.(?:ts|tsx|rs|swift|sh|json|plist|toml|html)$|(?:^|\/)(?:Makefile|product\.yaml)$/u;

// value: the folders the suite never reads, at any depth, and those it never reads at their own place: what a run, an
// install or a build writes, and the drafts.
const unread = new Set(['.artifacts', '.cache', '.git', 'node_modules', 'target', 'dist']);
const unreadAt = new Set(['__drafts__']);

// value: the folders and files that are a proof, which run as the channel of the sources, `next`, and quote its names;
// the scripts that build a bundle sit among the proofs but build what ships, so they are read as the product is.
const proofFolders = new Set(['__fixtures__', '__setup__', '__tests__', 'specs', 'stories']);
const proofFile = /\.(?:test|spec)\.tsx?$|_test\.rs$/u;
const builds = /(?:^|\/)specs\/bench\/[^/]+\.sh$/u;

// value: the pages an agent reads to use a brick, `<brick>/skill/SKILL.md`, which a generator writes from the brick's
// declarations with the program of the channel it runs as: the sources', `next`, like the proofs. A page names that
// channel alone, and its commands run that channel's program (SPACES-3 read, finding 4).
const skillPage = /(?:^|\/)skill\/SKILL\.md$/u;
const sources = channelOf(undefined);
const every = Object.keys(channels).filter((one): one is Channel => one in channels);

function escaped(text: string): string {
    return text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

// value: what names a channel of those given, every channel unless named: its id, its app and its leaf where they are
// not the product's word, and the folders and command its leaf names under the roots of a home; and the identifier
// retired.
export function naming(of: readonly Channel[] = every): RegExp {
    const words = of
        .map((one) => channels[one])
        .flatMap(({ app, id, leaf }) => [
            escaped(id),
            ...[app, leaf].filter((word) => !product.test(word)).map((word) => escaped(word)),
            ...roots.map((root) => `${escaped(`${root}/${leaf}`)}(?![A-Za-z0-9_.-])`),
        ]);
    return new RegExp([...words, escaped(retired)].join('|'), 'u');
}

function proof(path: string): boolean {
    if (builds.test(path)) {
        return false;
    }
    const steps = path.split('/');
    return steps.some((step) => proofFolders.has(step)) || proofFile.test(path);
}

function walked(files: Files, folder: string): readonly string[] {
    return files.list(folder).flatMap((entry) => {
        const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
        if (unread.has(entry.name) || unreadAt.has(path)) {
            return [];
        }
        return entry.folder ? walked(files, path) : [path];
    });
}

// invariant: a sentence of a contract shows the folder of the state as the release has it, a mark `typed` fills with the
// one of the program that is running: a word shown, never a path opened, so it names no channel there and nowhere else.
export function unmarked(path: string, text: string): string {
    return path.includes('/contract/') ? text.replaceAll(folder, '') : text;
}

// value: the files of the tree that name a channel outside its table: every file the suite reads but the table, the
// installer and the proofs.
export function named(files: Files): readonly string[] {
    const names = naming();
    const others = naming(every.filter((one) => one !== sources));
    return walked(files, '').filter((path) => {
        if (skillPage.test(path)) {
            return others.test(files.read(path) ?? '');
        }
        return (
            read.test(path) &&
            path !== table &&
            path !== installer &&
            !proof(path) &&
            names.test(unmarked(path, files.read(path) ?? ''))
        );
    });
}

// value: the program a skill page runs a command with: the first word of each example and of each usage.
const ran = /^(?:```sh\n|Usage: `)(?<program>[^\s`]+)/gmu;

// invariant: the commands of a skill page run the program of the sources' channel, the one its generator is handed
// from the table, and no other channel's.
function skilled(files: Files): readonly string[] {
    const { program } = placeOf(sources);
    return walked(files, '')
        .filter((path) => skillPage.test(path))
        .flatMap((path) => {
            const text = files.read(path) ?? '';
            return [...text.matchAll(ran)]
                .filter(({ groups }) => groups?.program !== program)
                .map(({ groups, index }) => {
                    const line =
                        text.slice(0, index).split('\n').length + (text[index] === '`' ? 1 : 0);
                    return `${path}:${String(line)}: runs \`${groups?.program ?? ''}\`: a skill page's commands run the program of the sources' channel, \`${program}\`, as its generator writes it`;
                });
        });
}

// value: a lot as the plan names it, words in capitals joined by dashes: `SPACES-2`, which `lots.txt` cannot hold, since
// a word and a number alone is a rule's shape there (`specs/__setup__/lots.ts`), so the line is held to that shape.
const lot = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/u;

// invariant: no file names a channel but the table, which every name is drawn from, and the files of the list, each
// owed to the lot that draws its names from the table instead: a file that names one and is not listed is refused, a
// listed file that names none any more must leave the list, and a line names one file once, with its lot.
export function unbaked(files: Files): readonly string[] {
    const refused: string[] = [];
    const listed = new Set<string>();
    for (const [index, line] of (files.read(owedFile) ?? '').split('\n').entries()) {
        if (line.trim() === '') {
            continue;
        }
        const [path = '', owner = '', ...rest] = line.split(' ');
        const at = `${owedFile}:${String(index + 1)}`;
        if (!lot.test(owner) || rest.length > 0) {
            refused.push(`${at}: \`${line}\` is no \`<path> <lot>\``);
        } else if (listed.has(path)) {
            refused.push(`${at}: ${path} is listed twice`);
        }
        listed.add(path);
    }
    const found = named(files);
    return [
        ...refused,
        ...found
            .filter((path) => !listed.has(path))
            .map(
                (path) =>
                    `${path}: names a channel: draw the name from ${table}, or list the file in ${owedFile} with the lot that does`,
            ),
        ...[...listed]
            .filter((path) => !found.includes(path))
            .map((path) => `${owedFile}: ${path} names no channel any more: remove its line`),
        ...skilled(files),
    ];
}
