import type { Device, MachineChecks } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { checkRows } from '../../../../../application/fleet/rules.ts';
import type { IconName } from '../../parts/icons.tsx';

// value: a column of the matrix: a computer, the glyph of its kind (a device, a macOS or a Linux virtual machine) and
// value: the kind's name its head's tooltip says.
export type Column = {
    readonly icon: IconName;
    readonly id: string;
    readonly kind: string;
    readonly name: string;
};

// value: a device's columns under its name: the device first, then its machines in their order.
export type Group = { readonly columns: readonly Column[]; readonly name: string };

export type Mark = 'empty' | 'fail' | 'pass' | 'unread';

export type MatrixRow = {
    readonly cells: readonly Mark[];
    readonly declared: string;
    readonly failing: boolean;
    readonly key: string;
    readonly name: string;
    readonly unread: boolean;
};

export type Matrix = { readonly groups: readonly Group[]; readonly rows: readonly MatrixRow[] };

function machineColumn(id: string, name: string, system: string | undefined): Column {
    if (system === 'macos') {
        return { icon: 'vmmac', id, kind: 'macOS virtual machine', name };
    }
    if (system === 'linux') {
        return { icon: 'vmlin', id, kind: 'Linux virtual machine', name };
    }
    return { icon: 'cube', id, kind: 'Virtual machine', name };
}

function groupOf(device: Device): Group {
    return {
        columns: [
            { icon: 'host', id: device.id, kind: 'Device', name: device.name },
            ...(servedOf(device.machines) ?? []).map((machine) =>
                machineColumn(machine.id, machine.name, servedOf(machine.system)),
            ),
        ],
        name: device.name,
    };
}

// invariant: the matrix (F10 A) holds a row per check by the fleet's counting rule, failing first, and a column per
// computer grouped under its device; a cell is empty where the check is not declared.
export function matrixOf(devices: readonly Device[], health: readonly MachineChecks[]): Matrix {
    const groups = devices.map(groupOf);
    const columns = groups.flatMap((group) => group.columns);
    const rows = checkRows(health).map((row) => ({
        cells: columns.map((column): Mark => {
            if (row.fail.has(column.id)) {
                return 'fail';
            }
            if (row.unread.has(column.id)) {
                return 'unread';
            }
            return row.pass.has(column.id) ? 'pass' : 'empty';
        }),
        declared: `Declared by ${[...row.machinefiles].join(', ')}`,
        failing: row.fail.size > 0,
        key: row.key,
        name: row.name,
        unread: row.unread.size > 0,
    }));
    return { groups, rows };
}
