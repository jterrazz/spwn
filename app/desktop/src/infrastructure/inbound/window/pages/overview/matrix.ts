import type {
    Device,
    LibraryEntry,
    MachineChecks,
} from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { checkRows } from '../../../../../application/fleet/rules.ts';
import { checkNamed } from '../../../../../application/fleet/said.ts';
import type { IconName } from '../../parts/icons.tsx';
import { machineIcon } from '../../parts/machine-icon.ts';
import { checkedAt } from './post.ts';

// value: a column of the matrix: a computer, its icon, the name of its kind, which its head's tooltip says, and when its
// value: own checks were read.
export type Column = {
    readonly at?: number;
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

const KINDS: Readonly<Record<string, string>> = {
    linux: 'Linux virtual machine',
    macos: 'macOS virtual machine',
};

function groupOf(
    device: Device,
    health: readonly MachineChecks[],
    library: readonly LibraryEntry[],
): Group {
    const datedOf = (id: string): Pick<Column, 'at'> => {
        const row = health.find((one) => one.machine === id);
        const at = row === undefined ? undefined : checkedAt(row);
        return at === undefined ? {} : { at };
    };
    return {
        columns: [
            {
                ...datedOf(device.id),
                icon: 'host',
                id: device.id,
                kind: 'Device',
                name: device.name,
            },
            ...(servedOf(device.machines) ?? []).map((machine) => ({
                ...datedOf(machine.id),
                icon: machineIcon(machine, library),
                id: machine.id,
                kind: KINDS[servedOf(machine.system) ?? ''] ?? 'Virtual machine',
                name: machine.name,
            })),
        ],
        name: device.name,
    };
}

// invariant: the matrix (F10 A) holds a row per check by the fleet's counting rule, failing first, and a column per
// computer grouped under its device; a cell is empty where the check is not declared.
export function matrixOf(
    devices: readonly Device[],
    health: readonly MachineChecks[],
    library: readonly LibraryEntry[],
): Matrix {
    const groups = devices.map((device) => groupOf(device, health, library));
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
        name: row.key === 'programs' ? row.name : checkNamed(row.name, library),
        unread: row.unread.size > 0,
    }));
    return { groups, rows };
}
