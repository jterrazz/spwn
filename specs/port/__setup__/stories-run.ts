import { join } from 'node:path';

import {
    apart,
    differs,
    droppedFiles,
    lines,
    listed,
    passingFiles,
    read,
    tells,
} from '../../__setup__/stories.ts';
import { notOpenSentence } from '../../__setup__/told.ts';

const [report, list, root] = process.argv.slice(2);

// value: the story files the port drops by a decision, from the repository's root.
const droppedList = 'specs/port/stories-dropped.txt';

async function text(path: string): Promise<string> {
    const file = Bun.file(path);
    return (await file.exists()) ? await file.text() : '';
}

async function refusal(): Promise<string | undefined> {
    if (report === undefined || list === undefined || root === undefined) {
        return 'refused: the run is given the runner report, the list of passing stories and the root of the repository';
    }
    const reported = read(await text(report), root);
    if (typeof reported === 'string') {
        return reported;
    }
    const droppedText = await text(join(root, droppedList));
    const split = apart(reported, droppedFiles(droppedText));
    const told = split.kept;
    for (const line of [...lines(told), ...split.told]) {
        process.stdout.write(`${line}\n`);
    }
    process.stdout.write(
        `${String(told.passing)} of ${String(told.stories.length)} stories pass on the TypeScript program, ${String(split.told.length)} story files dropped by a decision\n`,
    );
    const sentence = notOpenSentence(await text(join(root, 'app/cli/messages.yaml')));
    const counted = new Map<string, boolean>();
    for (const file of new Set(told.stories.map((one) => one.file))) {
        const story = await text(join(root, file));
        counted.set(file, tells(file, story, sentence));
    }
    const passing = passingFiles(told, (file) => counted.get(file) === true);
    process.stdout.write(
        `${String(passing.length)} story files pass and tell more than not-open: ${list} holds them\n`,
    );
    const differences = [...split.stale, ...differs(listed(await text(list)), passing)];
    return differences.length === 0
        ? undefined
        : `refused: ${list} is not the run:\n${differences.join('\n')}`;
}

const refused = await refusal();
if (refused !== undefined) {
    process.stderr.write(`${refused}\n`);
}
process.exitCode = refused === undefined ? 0 : 1;
