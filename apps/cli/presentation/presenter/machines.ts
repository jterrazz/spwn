import { cell } from '../ui/view.ts';
import type { Cell, Mark, View } from '../ui/view.ts';
import { held, list, text, yes } from './read.ts';

// value: the mark each state of a machine is drawn with, as the engine says it.
const states: Readonly<Record<string, Mark>> = { running: 'fine', stopped: 'absent' };

function state(said: string): Cell {
    return cell(said, '', states[said] ?? '');
}

// value: the kind of a machine as the Overview says it: This Mac, or a machine a Mac runs.
const kinds: Readonly<Record<string, string>> = { 'this-mac': 'This Mac' };
const guest = 'Virtual machine';

// value: the machine that made one, by the name it had then, and whether it is there no more; empty for the owner's.
export function makerOf(document: unknown): string {
    const maker = held(document, 'maker');
    const name = text(maker, 'name');
    return yes(maker, 'gone') ? `${name}, deleted` : name;
}

// invariant: a fleet is drawn as a table of its machines, their name and their state; a fleet that shows why no act
// reaches a machine draws that reason in a column of its own, empty for a machine every act reaches, and one that holds
// a machine another made says who made each, empty for the owner's. A machine given a
// title, This Mac named by its first run, is drawn by it, and the fleet then says each machine's kind in a column of
// its own beside the name, This Mac kept there. What the engine notes of its machines, why one could not be read, is
// said under the table, once for all those it is the same for.
export function fleet(document: unknown): View {
    const refused = yes(document, 'refused');
    const machines = list(document, 'machines');
    const titled = machines.some((one) => text(one, 'title') !== '');
    const made = machines.some((one) => makerOf(one) !== '');
    const columns = [
        'name',
        ...(titled ? ['kind'] : []),
        'state',
        ...(made ? ['made by'] : []),
        ...(refused ? ['note'] : []),
    ];
    const rows = machines.map((one) => {
        const title = text(one, 'title');
        const named = cell(title === '' ? text(one, 'name') : title, 'strong');
        const kind = titled ? [cell(kinds[text(one, 'kind')] ?? guest)] : [];
        const by = made ? [cell(makerOf(one))] : [];
        const row = [named, ...kind, state(text(one, 'state')), ...by];
        return refused ? [...row, cell(text(one, 'refused'))] : row;
    });
    const notes = [
        ...new Set(machines.map((one) => text(one, 'note')).filter((note) => note !== '')),
    ];
    const why = notes.map((note) => cell(note));
    return {
        blocks: [
            { columns, kind: 'table', rows },
            ...(why.length === 0 ? [] : [{ kind: 'lines' as const, lines: why }]),
        ],
    };
}

// invariant: a machine whose make has something to tell its owner says it under its fields, in the engine's words. One
// that a machine made from a Machinefile says which keys of it wait for the owner.
export function machine(document: unknown): View {
    const note = text(document, 'note');
    const waits = list(document, 'waits').filter((key) => typeof key === 'string');
    return {
        blocks: [
            {
                fields: [
                    { label: 'name', value: cell(text(document, 'name'), 'strong') },
                    { label: 'state', value: state(text(document, 'state')) },
                    ...(waits.length === 0
                        ? []
                        : [{ label: 'waits for the owner', value: cell(waits.join(', ')) }]),
                ],
                kind: 'fields',
            },
            ...(note === '' ? [] : [{ kind: 'lines' as const, lines: [cell(note)] }]),
        ],
    };
}
