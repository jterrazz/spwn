import { createHash } from 'node:crypto';

import { caseFiles, fixture, programOf, read, treeOf } from './case.ts';
import type { Tree } from './case.ts';
import type { Folder } from './data.ts';
import { quote } from './program.ts';
import { same } from './verify.ts';

// value: what a real program said to one run: its exit and its streams, the folder it ran in written as the word a
// case says it by.

export interface Said {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
}

// value: how a caller runs a real program of the guest it stands on, in a folder of its own that is the program's home:
// the program, the words after it and the input it reads; the folder is written back as `$WORKDIR` by the caller.

export type Ask = (program: string, words: readonly string[], stdin: string) => Said;

// value: what a row says of the real run beside the case and the hash of its bytes: the image, the release, the host,
// the runner and the moment.

export interface Marks {
    readonly at: string;
    readonly host: string;
    readonly image: string;
    readonly release: string;
    readonly runner: string;
}

export interface Attested {
    readonly findings: readonly string[];
    readonly row: string;
}

function hash(bytes: string): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

// invariant: a real run attests a case when each of its runs exits as the case says and prints, stream by stream, what
// the case says: byte for byte outside its placeholders, each placeholder one value of its shape. A case a real run
// disagreed with has a finding for each run and no row, and the case file is never rewritten.

export function attest(folder: Folder, path: string, ask: Ask, marks: Marks): Attested {
    const tree: Tree = treeOf(folder);
    const found = read(tree)[path];
    if (found === undefined || !caseFiles(tree).includes(path)) {
        return { findings: [`${path}: is no case of the emulator`], row: '' };
    }
    fixture(tree, path.slice(0, path.lastIndexOf('/')), found.fixture);
    const findings = found.runs.flatMap((run, at) => {
        const where = `${path}, run ${at + 1} \`${run.command}\``;
        const printed = ask(
            programOf(path),
            run.command.split(/\s+/u).filter((word) => word !== ''),
            run.stdin,
        );
        return [
            printed.exit === run.exit
                ? ''
                : `${where}: exits ${printed.exit}, the case says ${run.exit}`,
            same(run.stdout, printed.stdout)
                ? ''
                : `${where}: prints ${quote(printed.stdout)} on stdout, the case says ${quote(run.stdout)}`,
            same(run.stderr, printed.stderr)
                ? ''
                : `${where}: prints ${quote(printed.stderr)} on stderr, the case says ${quote(run.stderr)}`,
        ].filter((finding) => finding !== '');
    });
    const row =
        findings.length > 0
            ? ''
            : `- case: ${path}\n  hash: ${hash(folder.files[path] ?? '')}\n  image: ${marks.image}\n  release: ${marks.release}\n  host: ${marks.host}\n  runner: ${marks.runner}\n  at: '${marks.at}'\n`;
    return { findings, row };
}
