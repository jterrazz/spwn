import { join } from 'node:path';

import { notOpenSentence } from '../../__setup__/told.ts';
import { differs, lines, listed, passingFiles, read, tells } from './report.ts';

const [report, list, root] = process.argv.slice(2);

async function text(path: string): Promise<string> {
    const file = Bun.file(path);
    return (await file.exists()) ? await file.text() : '';
}

async function refusal(): Promise<string | undefined> {
    if (report === undefined || list === undefined || root === undefined) {
        return 'refused: the run is given the runner report, the list of passing stories and the root of the repository';
    }
    const told = read(await text(report), root);
    if (typeof told === 'string') {
        return told;
    }
    for (const line of lines(told)) {
        process.stdout.write(`${line}\n`);
    }
    process.stdout.write(
        `${String(told.passing)} of ${String(told.stories.length)} stories pass\n`,
    );
    const passing = passingFiles(told);
    const sentence = notOpenSentence(await text(join(root, 'apps/cli/messages.yaml')));
    let telling = 0;
    for (const file of passing) {
        telling += tells(file, await text(join(root, file)), sentence) ? 1 : 0;
    }
    process.stdout.write(
        `${String(passing.length)} story files pass, ${String(telling)} of them tell more than not-open: ${list} holds them all\n`,
    );
    const differences = differs(listed(await text(list)), passing);
    return differences.length === 0
        ? undefined
        : `refused: ${list} is not the run:\n${differences.join('\n')}`;
}

const refused = await refusal();
if (refused !== undefined) {
    process.stderr.write(`${refused}\n`);
}
process.exitCode = refused === undefined ? 0 : 1;
