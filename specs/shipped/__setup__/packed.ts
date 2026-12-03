import { createHash } from 'node:crypto';

const [program, packed] = process.argv.slice(2);

// value: how hard a guest's program is compressed: the engine unpacks it once a process, and carries it for its life.
const level = 19;

// invariant: a guest's program is compressed, `<packed>.program.zst`, and laid beside the sum of its own bytes,
// `<packed>.sha256`, which the engine holds it to once unpacked before it ships it; the sum is written last, so a pack
// cut short leaves no sum and is never shipped. The two names differ before their last dot, since a build that embeds
// files names each by what comes before it.
async function packing(): Promise<readonly string[]> {
    if (program === undefined || packed === undefined) {
        return ['refused: the pack is given the program and the name of what it lays'];
    }
    if (!(await Bun.file(program).exists())) {
        return [`refused: ${program} is not there, so it cannot be packed`];
    }
    const bytes = new Uint8Array(await Bun.file(program).arrayBuffer());
    await Bun.write(`${packed}.program.zst`, Bun.zstdCompressSync(bytes, { level }));
    await Bun.write(`${packed}.sha256`, `${createHash('sha256').update(bytes).digest('hex')}\n`);
    return [];
}

const found = await packing();
for (const refusal of found) {
    process.stderr.write(`${refusal}\n`);
}
process.exitCode = found.length === 0 ? 0 : 1;
