import { carried } from './ahead.ts';
import { open } from './struck.ts';
import { unproved } from './unproved.ts';

// value: a program and the metafile of its build and, for one built to start from bytecode, its bare runtime.
const [program, metafile, runtime] = process.argv.slice(2);

async function read(path: string): Promise<string> {
    try {
        return await Bun.file(path).text();
    } catch {
        return '';
    }
}

async function started(path: string, bytes: Uint8Array): Promise<readonly string[]> {
    if (runtime === undefined) {
        return [];
    }
    if (!(await Bun.file(runtime).exists())) {
        return [`refused: ${runtime} is not there, so whether ${path} holds bytecode is unknown`];
    }
    return carried(path, bytes, new Uint8Array(await Bun.file(runtime).arrayBuffer()));
}

async function refusals(): Promise<readonly string[]> {
    if (program === undefined || metafile === undefined) {
        return ['refused: the check is given a program and the metafile of its build'];
    }
    if (!(await Bun.file(program).exists())) {
        return [`refused: ${program} is not there, so it cannot be checked`];
    }
    const bytes = new Uint8Array(await Bun.file(program).arrayBuffer());
    return [
        ...unproved(program, await read(metafile)),
        ...open(program, bytes),
        ...(await started(program, bytes)),
    ];
}

const found = await refusals();
for (const refusal of found) {
    process.stderr.write(`${refusal}\n`);
}
if (found.length === 0 && runtime !== undefined) {
    process.stdout.write(
        `${program} holds bytecode; that its runtime takes it is not checked here\n`,
    );
}
process.exitCode = found.length === 0 ? 0 : 1;
