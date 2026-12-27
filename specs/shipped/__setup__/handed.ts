import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// value: `lay` or `take`, the folder a program is handed over in, the channel, and where the program is built or used.
const [act, folder, channel, program] = process.argv.slice(2);

// value: what is handed over: the program, the metafile of its build and the report of what was taken out of it.
const parts = ['', '.json', '.trim'] as const;

const partial = 'uncommitted';

function git(...words: readonly string[]): string {
    const run = spawnSync('git', words, { encoding: 'utf8' });
    if (run.status !== 0) {
        throw new Error('refused: the commit of this clone cannot be read');
    }
    return run.stdout.trim();
}

// value: what a program is built from: the commit, the channel and the tag a release is built at. The desktop is no
// source of the command line, and a release writes its version there, so a change in it alone is not one here.
function built(): string {
    const changed = git(
        'status',
        '--porcelain',
        '--untracked-files=all',
        '--',
        ':/',
        ':(top,exclude)apps/desktop',
    );
    const tag = /^refs\/tags\/(?<tag>v.+)$/u.exec(process.env.GITHUB_REF ?? '')?.groups?.tag;
    return `${changed === '' ? git('rev-parse', 'HEAD') : partial} ${String(channel)} ${tag ?? 'dev'}`;
}

function sums(from: string): string {
    return parts
        .map((part) =>
            createHash('sha256')
                .update(readFileSync(`${from}${part}`))
                .digest('hex'),
        )
        .join('\n');
}

function copied(from: string, to: string): void {
    mkdirSync(dirname(to), { recursive: true });
    for (const part of parts) {
        copyFileSync(`${from}${part}`, `${to}${part}`);
    }
    chmodSync(to, 0o755);
}

// invariant: the guest's program for Linux is built and checked on Linux and handed to the Mac that builds the app,
// with what its check reads and, written last, what it was built from and the sum of each. A Mac takes it only from its
// own commit, channel and tag, with nothing uncommitted on either side and each sum the one written, then checks it
// again as a program it built itself.
function handing(lays: boolean, held: string, own: string): void {
    const [there, from] = [join(held, 'spwn'), join(held, 'from')];
    if (lays) {
        rmSync(held, { force: true, recursive: true });
        copied(own, there);
        writeFileSync(from, `${built()}\n${sums(there)}\n`);
        return;
    }
    const copy = `copy .artifacts/door/shipped/ from the Linux bench where make guest-programs CHANNEL=${String(channel)} ran, at this commit`;
    let said = '';
    let read = '';
    try {
        said = readFileSync(from, 'utf8');
        read = sums(there);
    } catch {
        throw new Error(`refused: ${held} holds no guest's program for Linux: ${copy}`);
    }
    const [source = '', ...written] = said.trimEnd().split('\n');
    const mine = built();
    if (source !== mine || mine.startsWith(partial)) {
        throw new Error(
            `refused: the guest's program in ${held} was built from ${source}, and this clone is at ${mine}: ${copy}`,
        );
    }
    if (written.join('\n') !== read) {
        throw new Error(`refused: ${held} is not what the Linux bench left there: ${copy}`);
    }
    copied(there, own);
}

try {
    if (
        (act !== 'lay' && act !== 'take') ||
        folder === undefined ||
        channel === undefined ||
        program === undefined
    ) {
        throw new Error('refused: say lay or take, the folder, the channel and the program');
    }
    handing(act === 'lay', folder, program);
} catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
}
