import { lacking, whole } from './removed.ts';
import { open } from './struck.ts';
import { unproved } from './unproved.ts';

// value: a program and the metafile of its build and, for one built with parts of Bun taken out, the report of them.
const [program, metafile, report] = process.argv.slice(2);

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
    const bytes = new Uint8Array(await Bun.file(program).arrayBuffer());
    const said = [...unproved(program, await read(metafile)), ...open(program, bytes)];
    if (said.length > 0 || (report === undefined && whole(bytes))) {
        return said;
    }
    return await lacking(program, report === undefined ? '' : await read(report));
}

const found = await refusals();
for (const refusal of found) {
    process.stderr.write(`${refusal}\n`);
}
process.exitCode = found.length === 0 ? 0 : 1;
