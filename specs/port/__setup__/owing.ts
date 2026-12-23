import type { Untranslated } from '../../__setup__/ledger.ts';
import { oracleText } from './oracle.ts';

function holds(root: string, path: string): string | undefined {
    return oracleText(root, path);
}

function escaped(name: string): string {
    return name.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

// value: the folder of the ledgers, whose files never stand for a test.
const ledgers = 'specs/port/';

// value: the path a line of `untranslated.txt` names for a call the oracle composes and the port does not declare
// yet: `call::<name>`, never a file of the repository.
export const callBy = 'call';

// value: the path a line of `untranslated.txt` names for a command of `app/cli/commands.yaml` the port drops by a
// decision: `command::<group>.<verb>`, its words joined by a dot, held by `app/cli/commands.yaml` while the oracle
// embeds it, never a file of the repository.
export const commandBy = 'command';

// value: whether a line names a call, or a command dropped by a decision: the two kinds no file of the repository holds.
function named(one: { readonly dropped: string; readonly path: string }): boolean {
    return one.path === callBy || (one.path === commandBy && one.dropped !== '');
}

// value: whether a file holds what a line of `untranslated.txt` names: a Go test file its test function,
// `func Test<Name>(`, at the start of a line; a file that is no Go and no ledger the name in quotes.
function names(path: string, name: string, text: string): boolean {
    if (path.endsWith('.go')) {
        return (
            path.endsWith('_test.go') &&
            name.startsWith('Test') &&
            new RegExp(String.raw`^func ${escaped(name)}\(`, 'mu').test(text)
        );
    }
    return !path.startsWith(ledgers) && text.includes(`"${name}"`);
}

// invariant: a line is owed when its file holds the test it names, and the lot that owes it is a lot of the plan
// not yet merged; a line dropped names no lot, its citation the reader's to find.
export function owed(
    root: string,
    lines: readonly Untranslated[],
    plan: ReadonlySet<string>,
    merged: ReadonlySet<string> = new Set(),
): readonly string[] {
    return lines.flatMap((one) => {
        const standing =
            (named(one) && /^[a-z]+\.[a-z-]+$/u.test(one.name)) ||
            names(one.path, one.name, holds(root, one.path) ?? '');
        const missing = standing
            ? []
            : [`${one.path} holds no ${one.path.endsWith('.go') ? 'Go test' : 'line'} ${one.name}`];
        const where = `untranslated.txt:${String(one.line)}: ${one.name} is owed by ${one.owner}`;
        if (one.dropped !== '') {
            return missing;
        }
        const unplanned = merged.has(one.owner)
            ? [`${where}, a lot already merged`]
            : plan.has(one.owner)
              ? []
              : [`${where}, which is no lot of the plan`];
        return [...missing, ...unplanned];
    });
}
