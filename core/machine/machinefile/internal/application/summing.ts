import type { Sum } from '../domain/machinefile.ts';
import type { Planned } from './planning.ts';

// value: each step as the digest of its plan binds it: whole, but its input, by its mark (`Value.mark`), so an input that
// changed is another plan and the digest shown helps nobody guess what it holds.
export function summed(steps: readonly Planned[]): readonly Sum[] {
    return steps.map((p) => ({
        key: p.key,
        does: p.step.does(),
        run: p.step.run(),
        ...(p.step.input() === undefined ? {} : { input: p.step.input()?.mark() }),
        ...(p.step.files().length > 0 ? { files: p.step.files() } : {}),
        ...(p.step.unknown()[1] ? { unknown: p.step.unknown()[0] } : {}),
        ...(p.step.root() ? { root: true } : {}),
        ...(p.removes ? { removes: true } : {}),
    }));
}
