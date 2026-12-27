// value: how an installation of a whole Machinefile ended, by its line in the Journal: cut by the end of its engine, by its
// value: person, or ended well.
const ENDINGS = {
    cut: {
        failure: 'machinefile.step-failed',
        outcome: 'failed',
        sentence:
            "a step did not succeed on the machine; the steps of its key after it, and of every key that waits on it, were not run, and every other key's steps were",
    },
    done: { outcome: 'done', output: 'Unpacking tool (1.0) ...\n' },
} as const;

// value: the line the Journal keeps of it. `cut.test.ts` of the engine holds this shape to what the engine answers.
export const lineOf = (ending: keyof typeof ENDINGS, target = 'lab-2', at = 4) => ({
    actor: 'you',
    at: new Date(at).toISOString(),
    call: 'machinefile.apply',
    ...ENDINGS[ending],
    part: 'whole',
    target,
    took: 1000,
});

const CUT = new Set(['cut', 'unfinished']);

// value: the lines the Journal holds of the guest: its installation, cut or ended well, or none.
export function linesOf(fault: string): readonly object[] {
    if (CUT.has(fault)) {
        return [lineOf('cut')];
    }
    return fault === 'installed' ? [lineOf('done')] : [];
}
