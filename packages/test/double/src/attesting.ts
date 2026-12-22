import { missing, requested } from './asked.ts';
import type { Standing } from './asked.ts';
import { attest } from './attest.ts';
import type { Ask, Marks } from './attest.ts';
import { fixture, read, treeOf } from './case.ts';
import type { Case } from './case.ts';
import type { Folder } from './data.ts';

// value: a home of one case's own, with the files it starts from, where its programs run; `remove` takes it away.
export interface Home {
    readonly ask: Ask;
    readonly remove: () => void;
}

// value: what a case starts from: the files of its home, its variables, and the listeners that answer meanwhile.
export interface Ground {
    readonly env: readonly string[];
    readonly files: Readonly<Record<string, string>>;
    readonly serve: Case['serve'];
}

// value: the computer a real run stands on: how it lays a home for a case, and what it says of itself.
export interface Host {
    readonly home: (ground: Ground) => Home;
    readonly marks: () => Marks;
}

export interface Attesting {
    readonly findings: readonly string[];
    readonly missing: readonly string[];
    readonly rows: string;
}

// invariant: the computer is asked nothing while something is missing; then each case runs in a home of its own, which
// is taken away however the case ends.
export function attesting(folder: Folder, standing: Standing, host: Host): Attesting {
    const lacking = missing(folder, standing);
    if (lacking.length > 0) {
        return { findings: [], missing: lacking, rows: '' };
    }
    const tree = treeOf(folder);
    const cases = read(tree);
    const marks = host.marks();
    const done = requested(standing.request).map((path) => {
        const one = cases[path];
        const files = fixture(tree, path.slice(0, path.lastIndexOf('/')), one?.fixture ?? '');
        const home = host.home({ env: one?.env ?? [], files, serve: one?.serve ?? [] });
        try {
            return attest(folder, path, home.ask, marks);
        } finally {
            home.remove();
        }
    });
    return {
        findings: done.flatMap((each) => each.findings),
        missing: [],
        rows: done.map((each) => each.row).join(''),
    };
}
