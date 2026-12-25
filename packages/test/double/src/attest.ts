import { fixtureSum, hash } from './attested.ts';
import { caseFiles, programOf, read, treeOf } from './case.ts';
import type { Tree } from './case.ts';
import type { Folder } from './data.ts';
import { keyed, match, quote } from './program.ts';
import { doubles } from './systems.ts';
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

// invariant: the output of a run is read whatever order its JSON members came in when the scenario that answers it is
// `keyed`, as the emulator writes it, and as it was printed otherwise.
function ordered(program: string, words: readonly string[]): (stream: string) => string {
    const free = doubles()
        .filter((double) => double.program === program)
        .flatMap((double) => double.scenarios)
        .some((scenario) => scenario.keyed === true && match(scenario, words) !== undefined);
    return free ? keyed : (stream) => stream;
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
    const sum = fixtureSum(tree, path, found.fixture);
    const started = sum === '' ? '' : `  fixture: ${sum}\n`;
    const findings = found.runs.flatMap((run, at) => {
        const where = `${path}, run ${at + 1} \`${run.command}\``;
        const words = run.command.split(/\s+/u).filter((word) => word !== '');
        const printed = ask(programOf(path), words, run.stdin);
        const plain = ordered(programOf(path), words);
        return [
            printed.exit === run.exit
                ? ''
                : `${where}: exits ${printed.exit}, the case says ${run.exit}`,
            same(plain(run.stdout), plain(printed.stdout))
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
            : `- case: ${path}\n  hash: ${hash(folder.files[path] ?? '')}\n${started}  image: ${marks.image}\n  release: ${marks.release}\n  host: ${marks.host}\n  runner: ${marks.runner}\n  at: '${marks.at}'\n`;
    return { findings, row };
}
