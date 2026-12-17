import type { Call, Device, Machine } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { machineState } from '../../../../application/fleet/rules.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { placed } from '../../../../application/fleet/viewed.ts';
import type { IconName } from '../parts/icons.tsx';
import { runningOn } from './read.ts';

// value: what an entry of a menu or the palette does: ask an act, open a page, or open a sheet.
export type Doing =
    | { readonly call: Call; readonly kind: 'act' }
    | { readonly kind: 'go'; readonly route: string }
    | { readonly kind: 'pair' }
    | { readonly kind: 'spawn'; readonly machinefile?: string; readonly on?: string };

export type MenuItem = {
    readonly danger?: true;
    readonly disabled?: true;
    readonly doing: Doing;
    readonly icon: IconName;
    readonly label: string;
    readonly parted?: true;
};

export const acting = (name: string, inputs: Call['inputs']): Doing => ({
    call: { inputs, name },
    kind: 'act',
});

const history = (id: string): MenuItem => ({
    doing: { kind: 'go', route: `journal?machine=${encodeURIComponent(id)}` },
    icon: 'book',
    label: 'Its history',
});

function deviceAct(name: string, device: Device): Doing {
    if (device.linked === undefined) {
        return acting(name, { device: device.id });
    }
    return {
        kind: 'act',
        call: { name, windowDevice: device.id, inputs: { device: device.name } },
    };
}

export function unlinkOf(device: Device): MenuItem {
    return {
        danger: true,
        doing: deviceAct('devices.forget', device),
        icon: 'trash',
        label: 'Unlink this device…',
        parted: true,
    };
}

function deviceItems(device: Device): readonly MenuItem[] {
    const away = device.linked === true || servedOf(device.reach) === 'away';
    return [
        ...(away
            ? [
                  {
                      doing: deviceAct('devices.reach', device),
                      icon: 'redo' as const,
                      label: 'Try again now…',
                  },
              ]
            : []),
        history(device.id),
        ...(device.local ? [] : [unlinkOf(device)]),
    ];
}

function machineItems(view: View, device: Device, machine: Machine): readonly MenuItem[] {
    const { id } = machine;
    const operation = runningOn(view, id);
    const { key } = machineState(machine, device, operation);
    if (key === 'away') {
        return [history(id)];
    }
    const powered: readonly MenuItem[] =
        key === 'running'
            ? [
                  {
                      doing: acting('machines.restart', { name: id }),
                      icon: 'redo',
                      label: 'Restart…',
                  },
                  { doing: acting('machines.stop', { names: [id] }), icon: 'stop', label: 'Stop…' },
              ]
            : [];
    const busy = operation === undefined ? {} : { disabled: true as const };
    return [
        ...powered,
        ...(device.local && servedOf(machine.life) === 'temporary'
            ? [
                  {
                      doing: acting('machines.keep', { machine: id }),
                      icon: 'check' as const,
                      label: 'Keep it…',
                      ...busy,
                  },
              ]
            : []),
        {
            doing: acting('machines.rebuild', { machine: id }),
            icon: 'redo',
            label: 'Rebuild from its Machinefile…',
            ...busy,
        },
        history(id),
        {
            danger: true,
            doing: acting('machines.delete', { name: id }),
            icon: 'trash',
            label: operation === undefined ? 'Delete…' : 'Stop and delete…',
            parted: true,
        },
    ];
}

// invariant: the ⋯ menu holds the row actions' rules: during an operation Rebuild is closed and Delete becomes "Stop and
// invariant: delete"; Restart and Stop are offered only while it runs, never while it does not answer; a machine whose
// invariant: device is unreachable offers only its history.
export function menuOf(
    view: View,
    id: string,
    source: 'engine' | 'fixture' = 'fixture',
): readonly MenuItem[] {
    const { device, machine } = placed(view, id);
    if (device === undefined) {
        return [];
    }
    const items = machine === undefined ? deviceItems(device) : machineItems(view, device, machine);
    if (source === 'fixture') {
        return items;
    }
    return items.map((item) =>
        item.doing.kind === 'go' && item.doing.route.startsWith('journal?')
            ? { ...item, label: 'Open full Journal', doing: { kind: 'go', route: 'journal' } }
            : item,
    );
}
