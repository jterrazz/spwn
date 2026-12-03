import { cell } from '../ui/view.ts';
import type { Cell, Mark, View } from '../ui/view.ts';
import { list, text, yes } from './read.ts';

// value: the mark each state of a machine is drawn with, as the engine says it.
const states: Readonly<Record<string, Mark>> = { running: 'fine', stopped: 'absent' };

function state(said: string): Cell {
    return cell(said, '', states[said] ?? '');
}

// invariant: a fleet is drawn as a table of its machines, their name and their state; a fleet that shows why no act
// reaches a machine draws that reason in a column of its own, empty for a machine every act reaches.
export function fleet(document: unknown): View {
    const refused = yes(document, 'refused');
    const columns = refused ? ['name', 'state', 'note'] : ['name', 'state'];
    const rows = list(document, 'machines').map((machine) => {
        const row = [cell(text(machine, 'name'), 'strong'), state(text(machine, 'state'))];
        return refused ? [...row, cell(text(machine, 'refused'))] : row;
    });
    return { blocks: [{ columns, kind: 'table', rows }] };
}

export function machine(document: unknown): View {
    return {
        blocks: [
            {
                fields: [
                    { label: 'name', value: cell(text(document, 'name'), 'strong') },
                    { label: 'state', value: state(text(document, 'state')) },
                ],
                kind: 'fields',
            },
        ],
    };
}
