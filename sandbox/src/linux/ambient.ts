import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: the lines `<fact>: <bare> -> <boxed>` H5 (b) of TIER-R holds a box to.
export const knownDifferences = (): string =>
    readFileSync(join(import.meta.dir, 'differences.txt'), 'utf8');

function told(said: string): ReadonlyMap<string, string> {
    return new Map(
        said
            .trimEnd()
            .split('\n')
            .map((line) => {
                const at = line.indexOf(': ');
                return [line.slice(0, at), line.slice(at + 2)] as const;
            }),
    );
}

// value: the facts two runs of a probe, one line each `<fact>: <value>`, say differently, in the order they are said.
export function differences(bare: string, boxed: string): string {
    const outside = told(bare);
    const inside = told(boxed);
    return [...new Set([...outside.keys(), ...inside.keys()])]
        .filter((fact) => outside.get(fact) !== inside.get(fact))
        .map(
            (fact) =>
                `${fact}: ${outside.get(fact) ?? 'unsaid'} -> ${inside.get(fact) ?? 'unsaid'}\n`,
        )
        .join('');
}
