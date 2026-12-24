import { dirname } from 'node:path';

// value: the programs of the computer a story may start, each by its path: the shells and the plain tools a ground's
// scripts are written with. None opens a window, changes the computer or reaches another machine.
const PLAIN = ['cat', 'dash', 'echo', 'env', 'false', 'sh', 'sleep', 'true'];

// invariant: a story starts no program of the computer but those of `PLAIN`: what it runs is its program, the node that
// reads its streams, and what stands in its ground or its home. The guard answers for each start (`guard.c`), and the
// kernel of a Mac offers none, so there a run is not held.
// A ground whose proof is of a program the product takes from one path of the computer alone, as git, names that path in
// `own-reach`, one line each, and no other ground may start it.
export function allowing(given: {
    readonly guard?: string | undefined;
    readonly node: string;
    readonly program: string;
}): string {
    if (given.guard === undefined) {
        return 'bound=\n';
    }
    const plain = PLAIN.flatMap((name) => [`/bin/${name}`, `/usr/bin/${name}`]);
    return `printf '%s\\n' '${dirname(given.program)}/' '${given.node}' "$short/" "$(pwd -P)/" "$(cd "$HOME" 2> /dev/null && pwd -P || echo "$short")/" ${plain.join(' ')} > "$short/allowed"
[ ! -e own-reach ] || cat own-reach >> "$short/allowed"
bound="${given.guard} $short/refused $short/allowed"
`;
}

// invariant: a start the guard refused fails the whole story, whatever the program made of the refusal: the stand-in
// reads the record once the run and its engine ended, says it, and ends 125, which no story expects.
export const judged = `judged() {
    [ -s "$short/refused" ] || exit "$1"
    echo "the story reached for a program of this computer:" >&2
    cat "$short/refused" >&2
    exit 125
}
`;
