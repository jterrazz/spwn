import { open } from './struck.ts';

const [program] = process.argv.slice(2);

// invariant: a program is signed only when it names no switch of Bun: `make sign` asks this before any signature.
async function refusals(): Promise<readonly string[]> {
    if (program === undefined) {
        return ['refused: the seal is given the program about to be signed'];
    }
    if (!(await Bun.file(program).exists())) {
        return [`refused: ${program} is not there, so it cannot be signed`];
    }
    return open(program, new Uint8Array(await Bun.file(program).arrayBuffer()));
}

const found = await refusals();
for (const refusal of found) {
    process.stderr.write(`${refusal}\n`);
}
process.exitCode = found.length === 0 ? 0 : 1;
