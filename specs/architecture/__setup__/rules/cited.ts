import type { Files } from '../../../__setup__/files.ts';
import type { Rule } from '../rule.ts';

// value: the plans, reads and lots this repository was made by, in the forms a comment once cited them. None is in the
// tree, so none can be opened by who reads it.
const unreadable = new RegExp(
    [
        String.raw`\b[Aa]mendments? \d+`,
        String.raw`\bPLAN-TS\b`,
        String.raw`\bJUDGEMENT-\d[\d-]*`,
        String.raw`\bLONG-ACTIONS\b`,
        String.raw`\btoolkit/t\d/`,
        String.raw`\bdesign/[A-Z][A-Z-]*\.md`,
        String.raw`\bMF days?\b`,
        String.raw`\bTIER-R\b`,
        String.raw`\bRECONCILED\b`,
        String.raw`\bRESOURCES\.md\b`,
        String.raw`\bDECISIONS (?:of \d{4}-|\d{4}-|")`,
        String.raw`\borchestrator's (?:arbitration|order|ruling)`,
        String.raw`\b[A-Z\d]+-FIX\b`,
        String.raw`\b(?:ACTS-MARKED|BETA-CUT|BRIDGED-FIND|ENGINE-MEM|EXACT-LATER|FLEET-CONSENT|TEST-PACKAGE|TEST-SYSTEM|WHOLE-FLEET)\b`,
        String.raw`\b(?:BENCH|E2E|EXT|FORGET|GUEST|GUI|GUIDE|LA|MAC-BENCH|MF|NEXT|QA|SMOKE|SPACES|T\d)-[A-Z]+\d*(?:-[A-Z\d]+)*\b`,
    ].join('|'),
    'u',
);

// value: a line that is a comment whole, in every language of the tree, its mark and its prefix told from its words.
const comment = /^\s*(?:\/\/[/!]?|\/\*+|\*|#+)\s?(?:(?:invariant|value): )?(?<words>.*)$/u;

// value: the heading of an amendment in a page: it is the amendment, where a decision holds it, and cites none.
const heading = /^#+ Amendment \d+\b/u;

// value: the folders of no file of the repository: what a run, a build or an install writes, and the drafts, which are
// work for later.
const unread = new Set(['.artifacts', '.cache', '.git', '__drafts__', 'node_modules']);
const built = new Set([
    'apps/desktop/dist',
    'apps/desktop/native/target',
    'packages/native/door/target',
]);

function filesUnder(files: Files, folder: string): readonly string[] {
    return files.list(folder).flatMap((entry) => {
        const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
        if (unread.has(entry.name) || built.has(path)) {
            return [];
        }
        return entry.folder ? filesUnder(files, path) : [path];
    });
}

// invariant: a citation a comment breaks over two lines is found, at the line it begins on.
function citedIn(
    path: string,
    text: string,
): readonly { readonly cited: string; readonly line: number }[] {
    if (text.includes('\u0000')) {
        return [];
    }
    const page = path.endsWith('.md');
    const lines = text
        .split('\n')
        .map((line) =>
            page && heading.test(line) ? undefined : comment.exec(line)?.groups?.words,
        );
    return lines.flatMap((words, at) => {
        if (words === undefined) {
            return [];
        }
        const found = unreadable.exec(`${words} ${lines[at + 1] ?? ''}`);
        return found === null || found.index >= words.length
            ? []
            : [{ cited: found[0], line: at + 1 }];
    });
}

// invariant: a comment says its reason itself: it cites no plan, read or lot that is not in the repository.
export const readableReason: Rule = {
    check: ({ files }) =>
        filesUnder(files, '').flatMap((path) =>
            citedIn(path, files.read(path) ?? '').map(
                ({ cited, line }) =>
                    `${path}:${String(line)}: a comment cites "${cited}", which is not in the repository: say the reason itself, or nothing`,
            ),
        ),
    id: 'I-41',
    name: 'no comment cites a plan nobody can read',
    protects: 'a reason is read where it is written, by anyone, with the tree alone',
};
