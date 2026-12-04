import type { Files } from '../../../__setup__/files.ts';
import { lots } from '../../../__setup__/ledger.ts';
import type { Rule } from '../rule.ts';

// value: the one file that lists what still names the old program, one line `<path> <lot>` each; the file names the
// value: words itself, as the list of what it counts, and the name of the file, wherever a page writes it, is not a naming of them.
export const listFile = 'specs/port/station-words.txt';
const listName = listFile.slice(listFile.lastIndexOf('/') + 1);

// value: the file of the lots the plan holds, whose ids are the only lots a line of the list may name; it is written by
// value: `make port-lots`, never by hand, and one of those ids is the residue's own, so it is read as the list is.
export const lotsFile = 'specs/port/lots.txt';

// value: the words of the old program, written in pieces so that this file, which a rule reads, never carries them: its
// value: name at the head of a word, so that it is caught run into an identifier or a plural and spared inside another
// value: word, and the program it was before this one as the owner calls it; both in any case.
export const stood = ['sta', 'tion'].join('');
export const released = ['released', 'Spwn'].join(' ');
export const words = new RegExp(`(?<![A-Za-z])${stood}|${released}`, 'iu');

// value: the files the one residue of the cut writes (T5-LIFE, plan amendment 71 (c)): the engine refuses to open while the old program stands, with its
// value: one test, until both Macs are switched. They are the only files outside the list that may name it.
export const standing: readonly string[] = [
    'core/engine/engine/internal/application/old-install.ts',
    'core/engine/engine/internal/application/__tests__/old-install.test.ts',
];

// value: the files that hold the oracle's recorded bytes, which the rule never reads (plan amendment 119 (d)): the
// value: recording the desktop replays and the differential's record of the oracle. A prose file that quotes one of
// value: their answers whole is judged on its own words, the recorded answer left out of it.
export const recorded: readonly string[] = [
    'app/desktop/specs/pages/engine.json',
    'specs/port/differential/__fixtures__/oracle.json',
];

// value: the folders the rule never reads, each at its own place from the root: what the port leaves behind, the
// value: drafts, and the two builds the desktop and the door write; and the folders a run or an install writes, at any
// value: depth.
const unreadAt = new Set([
    '__drafts__',
    '__legacy__',
    'app/desktop/dist',
    'app/desktop/native/target',
    'native/door/target',
]);
const unread = new Set(['.artifacts', '.cache', '.git', 'node_modules']);

const lot = /^[A-Z][A-Z0-9-]*$/u;

function filesOf(files: Files, folder: string): readonly string[] {
    return files.list(folder).flatMap((entry) => {
        const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
        if (unread.has(entry.name) || unreadAt.has(path)) {
            return [];
        }
        return entry.folder ? filesOf(files, path) : [path];
    });
}

function parsed(text: string | undefined): unknown {
    try {
        return JSON.parse(text ?? 'null');
    } catch {
        return null;
    }
}

function toldOf(entry: unknown): unknown {
    return typeof entry === 'object' && entry !== null ? Reflect.get(entry, 'told') : undefined;
}

// invariant: the answers the recorded files keep that name the old program, each whole as the oracle told it: the
// told answers of the differential's record as written, and those of the recording as one line of JSON.
function answersOf(files: Files): readonly string[] {
    const told = toldOf(parsed(files.read(recorded[1] ?? '')));
    const record: readonly unknown[] =
        typeof told === 'object' && told !== null ? Object.values(told) : [];
    const recording = parsed(files.read(recorded[0] ?? ''));
    const replayed = Array.isArray(recording)
        ? recording.map((entry) => JSON.stringify(toldOf(entry)) ?? '')
        : [];
    return [...record, ...replayed].flatMap((answer) =>
        typeof answer === 'string' && answer.trim().startsWith('{') && words.test(answer)
            ? [answer.trim()]
            : [],
    );
}

function naming(files: Files, path: string, answers: readonly string[]): boolean {
    const text = files.read(path);
    const own = (written: string): string => {
        let left = written.replaceAll(listName, '');
        for (const answer of answers) {
            left = left.replaceAll(answer, '');
        }
        return left;
    };
    return (
        words.test(path.replaceAll(listName, '')) ||
        (text !== undefined &&
            !text.includes('\u0000') &&
            words.test(text) &&
            words.test(own(text)))
    );
}

type Listed = { readonly lot: string; readonly path: string };

function listed(files: Files): {
    readonly kept: readonly Listed[];
    readonly refused: readonly string[];
} {
    const kept: Listed[] = [];
    const refused: string[] = [];
    const known = lots(files.read(lotsFile) ?? '');
    for (const [index, line] of (files.read(listFile) ?? '').split('\n').entries()) {
        if (line.trim() === '') {
            continue;
        }
        const at = line.indexOf(' ');
        const path = at === -1 ? line : line.slice(0, at);
        const owner = at === -1 ? '' : line.slice(at + 1);
        if (!lot.test(owner)) {
            refused.push(
                `${listFile}:${String(index + 1)}: \`${line}\` is no \`<path> <lot>\`, the lot being the one that clears it`,
            );
        } else if (kept.some((one) => one.path === path)) {
            refused.push(`${listFile}:${String(index + 1)}: ${path} is listed twice`);
        } else {
            if (!known.has(owner)) {
                refused.push(
                    `${listFile}:${String(index + 1)}: ${path} names the lot ${owner}, which ${lotsFile} does not hold`,
                );
            }
            kept.push({ lot: owner, path });
        }
    }
    return { kept, refused };
}

// invariant: no file of the repository outside the oracle's folder and the drafts names the old program (plan
// invariant: amendment 71) but the files its one residue writes, the oracle's recorded answers (`recorded`, wherever
// invariant: one is quoted whole) and the files of the list, which only falls: a file
// invariant: that names it and is neither is refused, and a listed file that names it no more, or is gone, must leave
// invariant: the list with the lot that cleared it.
export const unnamed: Rule = {
    check: (tree) => {
        const { files } = tree;
        const { kept, refused } = listed(files);
        const paths = new Set(kept.map((one) => one.path));
        const allowed = new Set([listFile, lotsFile, ...standing, ...recorded]);
        const answers = answersOf(files);
        const named = filesOf(files, '').filter(
            (path) => !allowed.has(path) && naming(files, path, answers),
        );
        return [
            ...refused,
            ...named
                .filter((path) => !paths.has(path))
                .map(
                    (path) =>
                        `${path}: names the old program: remove the words, or list the file in ${listFile} with the lot that clears it`,
                ),
            ...kept
                .filter((one) => !named.includes(one.path))
                .map(
                    (one) =>
                        `${listFile}: ${one.path} names the old program no more (${one.lot}): remove its line`,
                ),
        ];
    },
    id: 'I-34',
    name: 'nothing names the old program but the files owed to a lot',
    protects:
        'the program is its own: the old one is no concept of it, and each file that still names it is owed to the lot that clears it, a list that only falls',
};
