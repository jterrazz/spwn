import { open } from './struck.ts';
import { unproved } from './unproved.ts';

const [program, metafile] = process.argv.slice(2);

async function read(path: string): Promise<string> {
    try {
        return await Bun.file(path).text();
    } catch {
        return '';
    }
}

async function refusals(): Promise<readonly string[]> {
    if (program === undefined || metafile === undefined) {
        return ['refused: the check is given a program and the metafile of its build'];
    }
    if (!(await Bun.file(program).exists())) {
        return [`refused: ${program} is not there, so it cannot be checked`];
    }
    return [
        ...unproved(program, await read(metafile)),
        ...open(program, new Uint8Array(await Bun.file(program).arrayBuffer())),
    ];
}

const found = await refusals();
for (const refusal of found) {
    process.stderr.write(`${refusal}\n`);
}
process.exitCode = found.length === 0 ? 0 : 1;
