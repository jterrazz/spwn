import type { Cell, Tone } from '../../../application/page/document.ts';
import { field, rowed, worded } from './fields.ts';
import { COLOURS } from './navigation.ts';

const TONES: readonly Tone[] = ['bad', 'new', 'ok', 'plain', 'warn'];

function toned(value: unknown): Tone {
    return TONES.find((tone) => tone === value) ?? 'plain';
}

// invariant: a row of the fleet is a Mac or a machine as the engine lists it, in the order and under the colour the
// invariant: navigation gives it. Its state is the engine's sentence under the engine's tone; a Mac the engine gives
// invariant: no tone for is said plainly.
export function fleet(listed: unknown): Cell[][] {
    const rows: Cell[][] = [];
    let machines = 0;
    for (const mac of rowed(field(listed, 'All'), 'Macs')) {
        const unseen = field(mac, 'Unseen');
        rows.push([
            {
                kind: 'named',
                label: field(mac, 'ThisMac') === true ? 'This Mac' : worded(mac, 'Name'),
                mark: 'mac',
                nested: false,
            },
            { kind: 'text', quiet: true, text: worded(field(mac, 'Hardware'), 'Chip') },
            { kind: 'badge', text: worded(mac, 'Sentence'), tone: toned(field(unseen, 'Tone')) },
            { kind: 'text', quiet: true, text: worded(unseen, 'Line') },
        ]);
        for (const machine of rowed(mac, 'VMs')) {
            const head = field(machine, 'Head');
            rows.push([
                {
                    kind: 'named',
                    label: worded(machine, 'Name'),
                    mark: COLOURS[machines % COLOURS.length] ?? COLOURS[0],
                    nested: true,
                },
                {
                    kind: 'text',
                    quiet: true,
                    text: [worded(machine, 'Kind'), worded(machine, 'Image')]
                        .filter((said) => said !== '')
                        .join(' · '),
                },
                { kind: 'badge', text: worded(head, 'Sentence'), tone: toned(field(head, 'Tone')) },
                { kind: 'text', quiet: true, text: worded(head, 'Line') },
            ]);
            machines += 1;
        }
    }
    return rows;
}
