// value: the file of the files both engines leave whose bytes differ by a decision, one `<path> <kind> <mode> <decision>`
// a line: the path from the engine's home, the kind and the mode both must still leave it with, and the decision that
// asked for it.
export const bytesFile = 'specs/port/bytes.txt';

export type Differing = { readonly kind: string; readonly mode: string; readonly path: string };

// invariant: `bytes.txt` is read whole or refused: each line a path, a kind, a mode in octal, and the decision named,
// an amendment of the plan or a decision of the owner.
export function differingOf(text: string): {
    readonly listed: readonly Differing[];
    readonly refused: readonly string[];
} {
    const listed: Differing[] = [];
    const refused: string[] = [];
    for (const [index, line] of text.split('\n').entries()) {
        const [path = '', kind = '', mode = '', ...decision] = line.split(' ');
        const named = decision.join(' ');
        if (line === '') {
            continue;
        }
        if (
            !/^[0-7]{3,4}$/u.test(mode) ||
            kind === '' ||
            !/^(?:amendment|DECISIONS) /u.test(named)
        ) {
            refused.push(
                `bytes.txt:${String(index + 1)}: \`${line}\` is no \`<path> <kind> <mode> <amendment or DECISIONS ...>\``,
            );
        } else {
            listed.push({ kind, mode, path });
        }
    }
    return { listed, refused };
}

// invariant: a file `bytes.txt` lists is let through when both engines leave it at its path, each of the kind and the
// mode listed, whatever its bytes; any other difference of it stays, and a file listed that the two engines no longer
// leave with other bytes is stale.
export function differingBytes(
    differences: readonly string[],
    listed: readonly Differing[],
): readonly string[] {
    const excused = new Set<string>();
    const stale: string[] = [];
    for (const one of listed) {
        const head = `${one.path} ${one.kind} ${one.mode} `;
        const theirs = differences.find((line) => line.startsWith(`the oracle left ${head}`));
        const ours = differences.find((line) => line.startsWith(`the port left ${head}`));
        if (theirs === undefined || ours === undefined) {
            stale.push(
                `bytes.txt lets ${one.path} differ in its bytes, ${one.kind} ${one.mode}, and the two engines no longer leave it so`,
            );
        } else {
            excused.add(theirs);
            excused.add(ours);
        }
    }
    return [...differences.filter((line) => !excused.has(line)), ...stale];
}
