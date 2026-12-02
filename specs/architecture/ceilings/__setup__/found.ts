import type { Files } from '../../../__setup__/files.ts';
import { lines, untranslated } from './port.ts';

// value: the words an OWED test line carries when it names a Go test no ledger held (plan amendment 80).
export const foundMark = 'found in no ledger (amendment 80)';

// value: what the ledgers held at the base branch: `untranslated.txt` and `divergences.md`, as text.
export type Ledgers = { readonly divergences: string; readonly untranslated: string };

// value: the Go test a line of `untranslated.txt` owes, its file and its name, or none for a line that owes no test.
function owedTest(line: string): readonly [path: string, name: string] | undefined {
    const [key = '', ...rest] = line.split(' ');
    const [path = '', name = ''] = key.split('::');
    const owes = rest.join(' ').startsWith('owed by ');
    return owes && path.endsWith('_test.go') && name.startsWith('Test') ? [path, name] : undefined;
}

// invariant: the ceiling of the OWED tests rises only by lines found in no ledger (plan amendment 80): each names a Go
// test that exists, was held by no ledger at the base branch, and carries the mark; the rise they excuse is how many
// there are, and every other rise stays refused.
export function foundLines(files: Files, base: Ledgers): number {
    const held = `${base.untranslated}\n${base.divergences}`;
    return lines(files.read(untranslated) ?? '').filter((line) => {
        const owed = owedTest(line);
        if (owed === undefined || !line.includes(foundMark)) {
            return false;
        }
        const [path, name] = owed;
        return (files.read(path) ?? '').includes(`func ${name}(`) && !held.includes(name);
    }).length;
}
