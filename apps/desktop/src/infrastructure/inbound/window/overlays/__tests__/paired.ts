import { textOf } from '../../../../outbound/engine/fleet/asked.ts';

export const file = '@spwn/developer';
export const claim = {
    id: 'creating',
    call: 'machines.create',
    target: { kind: 'machine', name: 'lab-2' },
    started: 1,
    cancellable: true,
    steps: [],
    state: 'running',
    label: 'Creating Lab',
};

export type Tell = (data: unknown) => void;

// value: two computers of one press: both made and the first start held, or the second creation refused.
export function pairOf(fault: string) {
    const names: string[] = [];
    const made = () =>
        names.map((name, index) => ({
            ...claim,
            id: `creating-${String(index)}`,
            target: { kind: 'machine', name: name.toLowerCase() },
        }));
    const machines = () =>
        names.map((name) => ({ name, id: name.toLowerCase(), state: 'stopped' }));
    const reads: Record<string, (input: object) => unknown> = {
        'operations.list': () => ({
            operations: made().map((one) => ({ ...one, state: 'done', ended: 3 })),
        }),
        'machines.show': (input) =>
            machines().find((one) => one.id === textOf(input, 'name')) ?? {},
        'machinefile.list': (input) => ({
            machine: textOf(input, 'machine'),
            files: [{ file, source: '@spwn', matches: false }],
        }),
    };
    const answer = (call: string, input: object, tell: Tell): boolean => {
        if (call === 'machines.create') {
            names.push(textOf(input, 'name') ?? '');
            tell({ operation: made().at(-1) });
            if (fault === 'batch refused' && names.length === 2) {
                names.pop();
                tell({ failure: { code: 'machine.no-image', when: 'Image unavailable' } });
            } else {
                tell({ answer: machines().at(-1) });
            }
            return true;
        }
        const read = reads[call];
        if (read) {
            tell({ answer: read(input) });
        }
        return read !== undefined || call === 'machines.start';
    };
    return { answer, machines };
}
