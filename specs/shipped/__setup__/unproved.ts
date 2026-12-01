import { basename } from 'node:path';

// invariant: a program about to be shipped carries no seam of a proof: no file of a `specs/` folder (the oracle's
// harness under `specs/port/` among them) and no `fake/` is among the inputs its bundler took. The bundler's own
// metafile says what it took, so a program is passed only when that metafile reads, names this program among its
// outputs and lists at least one input, none of them a seam.
const seams = new Set(['fake', 'specs']);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsed(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

export function unproved(program: string, metafile: string): readonly string[] {
    const unknown = `refused: the metafile of ${program} cannot be read, so whether a seam of a proof reached its build is unknown`;
    const meta = parsed(metafile);
    if (!isRecord(meta) || !isRecord(meta.inputs) || !isRecord(meta.outputs)) {
        return [unknown];
    }
    const inputs = Object.keys(meta.inputs);
    const outputs = Object.keys(meta.outputs);
    if (inputs.length === 0 || !outputs.some((output) => basename(output) === basename(program))) {
        return [unknown];
    }
    return inputs
        .filter((input) => input.split('/').some((part) => seams.has(part)))
        .map(
            (input) =>
                `refused: ${program} was built from ${input}, a seam of a proof, which no shipped program carries`,
        );
}
