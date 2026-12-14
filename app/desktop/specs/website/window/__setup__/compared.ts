import type { Measured } from './measure.ts';
import type { State } from './state.ts';

function flat(measure: Measured): Record<string, number> {
    return { ...measure.flat, 'size.h': measure.size.height, 'size.w': measure.size.width };
}

// invariant: a row that differs turns its state red unless a decided difference names its part, every one of its kind
// invariant: (`tile`) or the one numbered (`tile03`); the frame's size is the row `size`, and what it says the row
// invariant: `text`. What a part marked `words` says is the row `<part>.words`, which `text` never covers: only a
// invariant: decided difference naming that part does. A decided difference with no reason covers nothing, and one
// invariant: whose part differs by no row is refused too, "decided but equal", so that no decision outlives its cause.
/** The rows of a state that differ from its reference and that no decided difference covers, each as one line. */
export function differing(state: State, reference: Measured, drawn: Measured): string[] {
    const held = new Set(
        state.decided.filter(([, reason]) => reason.trim() !== '').map(([part]) => part),
    );
    const used = new Set<string>();
    const covered = (row: string): boolean => {
        const numbered = row.split('.')[0] ?? row;
        const names = [numbered, /^\D+/u.exec(numbered)?.[0] ?? numbered].filter((name) =>
            held.has(name),
        );
        for (const name of names) {
            used.add(name);
        }
        return names.length > 0;
    };
    const before = flat(reference);
    const after = flat(drawn);
    const rows = [...new Set([...Object.keys(before), ...Object.keys(after)])]
        .filter((row) => before[row] !== after[row] && !covered(row))
        .map(
            (row) =>
                `${row}: reference ${String(before[row] ?? 'none')}, built ${String(after[row] ?? 'none')}`,
        );
    const words = state.parts
        .filter((part) => part[3] === 'words')
        .map(([name]) => [name, reference.words?.[name], drawn.words?.[name]] as const)
        .filter(([name, want, got]) => want !== got && !covered(`${name}.words`))
        .map(
            ([name, want, got]) =>
                `${name}.words: reference "${want ?? 'none'}", built "${got ?? 'none'}"`,
        );
    const text =
        reference.text === drawn.text || covered('text')
            ? []
            : [`text: reference "${reference.text}", built "${drawn.text}"`];
    const equal = [...held]
        .filter((part) => !used.has(part))
        .map((part) => `decided but equal: ${part}`);
    return [...rows, ...words, ...text, ...equal];
}
