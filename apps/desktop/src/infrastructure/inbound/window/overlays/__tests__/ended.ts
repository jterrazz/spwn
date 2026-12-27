import applied from '../../../../outbound/engine/fleet/__tests__/applied.json' with { type: 'json' };

// value: the line the Journal keeps of an installation of a whole Machinefile, cut or ended well, on the guest of these
// value: proofs. The engine's own proof, `cut.test.ts`, holds the sample to what the engine answers.
export const lineOf = (ending: keyof typeof applied, at = 4) => ({
    ...applied[ending],
    at: new Date(at).toISOString(),
    target: 'lab-2',
});

const CUT = new Set(['cut', 'fileless', 'unfinished']);

// value: the lines the Journal holds of the guest: its installation, cut or ended well, or none.
export function linesOf(fault: string): readonly object[] {
    if (CUT.has(fault)) {
        return [lineOf('cut')];
    }
    return fault === 'installed' ? [lineOf('done')] : [];
}
