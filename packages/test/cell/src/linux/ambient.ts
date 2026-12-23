import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { marker } from './cell.ts';

const onRunner = (): boolean => readFileSync(marker, 'utf8').startsWith('github-actions ');

// value: the lines `<fact>: <bare> -> <celled>` H5 (b) of TIER-R holds a cell to: a runner of GitHub mounts its own
// folders otherwise than the guests of the owner, so it has a list of its own, as exact.
export const knownDifferences = (): string =>
    readFileSync(
        join(import.meta.dir, onRunner() ? 'differences-runner.txt' : 'differences.txt'),
        'utf8',
    );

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
export function differences(bare: string, celled: string): string {
    const outside = told(bare);
    const inside = told(celled);
    return [...new Set([...outside.keys(), ...inside.keys()])]
        .filter((fact) => outside.get(fact) !== inside.get(fact))
        .map(
            (fact) =>
                `${fact}: ${outside.get(fact) ?? 'unsaid'} -> ${inside.get(fact) ?? 'unsaid'}\n`,
        )
        .join('');
}
