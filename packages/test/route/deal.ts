import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { emulated, filesOf, ignoring } from './files.ts';
import { amiss, awaitsGuest, costed, costsIn, heldBy, partIn, secondsOf, toldBy } from './parts.ts';
import type { Told } from './parts.ts';

// invariant: only a run in parts or its report needs the table. The guests of Real always run whole.
const readTable = (): string => readFileSync(join(import.meta.dir, 'seconds.txt'), 'utf8');

export function costs(): (file: string) => number {
    return costsIn(readTable());
}

const counted = (told: readonly Told[]): string =>
    `${String(told.reduce((sum, { tests }) => sum + tests, 0))} tests in ${String(told.length)} files`;

// value: the files one part of a vitest run holds, absolute, among those of a list or the test files under a folder.
export function deal(given: readonly string[]): number {
    const part = partIn(given);
    if (part === undefined) {
        throw new Error('refused: a deal names its part, as --part=1/2');
    }
    const files = given.filter((word) => !word.startsWith('-')).flatMap(filesOf);
    const words = heldBy(part, files, costs()).map((file) => resolve(file));
    process.stdout.write(`${words.join('\n')}\n`);
    return 0;
}

// invariant: `make test-ran` ends in 0 only when the reports of the parts, read from one folder, say that every file
// `make test` runs ran in one of them and in one alone. It writes what each file took beside them, in the shape of
// `seconds.txt`, the lines of the files another target runs kept, to take its place once a part grows too long.
export async function gathered(given: readonly string[]): Promise<number> {
    const table = readTable();
    const [folder = '', list = '', ...rest] = given.filter((word) => !word.startsWith('-'));
    const ignored = given.filter((word) => word.startsWith(ignoring));
    const files = [...filesOf(list), ...(await emulated([...ignored, ...rest]))];
    const reports = [...new Bun.Glob('*/*.{json,xml}').scanSync({ cwd: folder })].toSorted();
    const told = reports.map((report) => ({
        files: toldBy(readFileSync(join(folder, report), 'utf8'), resolve('.')),
        report,
    }));
    for (const { files: some, report } of told) {
        process.stdout.write(
            `${dirname(report)}: ${counted(some)}, ${secondsOf(some).toFixed(0)} s of tests\n`,
        );
    }
    const all = told.flatMap((one) => one.files);
    const ran = new Set(all.filter(({ tests }) => tests > 0).map(({ file }) => file));
    const awaiting = files.filter(
        (file) => !ran.has(file) && awaitsGuest(readFileSync(file, 'utf8')),
    );
    const wrong = amiss(
        files.filter((file) => !awaiting.includes(file)),
        all,
    );
    process.stdout.write(
        `${counted(all)}, of ${String(files.length)} on the disk, from ${String(reports.length)} report(s)\n`,
    );
    for (const file of awaiting) {
        process.stdout.write(`awaits the real kernel of a guest, no test elsewhere: ${file}\n`);
    }
    if (wrong.length > 0) {
        process.stderr.write(`${wrong.join('\n')}\nrefused: the parts are not the whole\n`);
        return 1;
    }
    const kept = table.split('\n').filter((line) => {
        const [, file = ''] = line.split(' ');
        return existsSync(file) && !files.includes(file);
    });
    writeFileSync(join(folder, 'seconds.txt'), costed(all, kept));
    return 0;
}
