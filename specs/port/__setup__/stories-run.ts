import { held, lines, read, settled, written } from './stories.ts';

const [report, floor, root] = process.argv.slice(2);

async function text(path: string): Promise<string> {
    const file = Bun.file(path);
    return (await file.exists()) ? await file.text() : '';
}

async function refusal(): Promise<string | undefined> {
    if (report === undefined || floor === undefined || root === undefined) {
        return 'refused: the run is given the runner report, the floor file and the root of the repository';
    }
    const told = read(await text(report), root);
    if (typeof told === 'string') {
        return told;
    }
    for (const line of lines(told)) {
        process.stdout.write(`${line}\n`);
    }
    process.stdout.write(
        `${String(told.passing)} of ${String(told.stories.length)} stories pass on the TypeScript program\n`,
    );
    const fell = settled(held(await text(floor)), told.passing);
    if (fell === undefined) {
        await Bun.write(floor, written(told.passing, told.stories.length));
    }
    return fell;
}

const refused = await refusal();
if (refused !== undefined) {
    process.stderr.write(`${refused}\n`);
}
process.exitCode = refused === undefined ? 0 : 1;
