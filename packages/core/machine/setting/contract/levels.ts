import type { Plans, Reads } from '../../../kernel/call/call.ts';
import { undoneIn } from '../../../kernel/call/undone.ts';
import { Document, label, object, required, string, wire } from '../../../kernel/schema/schema.ts';
import type { Carried } from '../../../kernel/schema/schema.ts';
import {
    adminStep,
    badLevel,
    badValue,
    damaged,
    deletedBlock,
    levelUnwatched,
    noHome,
    notApplied,
    notHere,
    notSet,
    ownersBlock,
    storeFailed,
    unknownSetting,
} from './errors.ts';

const text = string();
const value = wire.sometimes(wire.text());
export const choice = new Document<{ readonly value: string }>({
    address: 'packages/core/machine/setting/README.md',
    kind: 'setting-level',
    root: object('setting level', 'A public setting chosen or applied by inheritance.', {
        value: required(text, 'the public value', label),
    }),
});
export const switches = {
    all: { how: 'switch', help: 'change the level for all machines of the answering engine' },
    'with-machines': { how: 'switch', help: 'change the level for the device and its machines' },
} as const;

// value: `set`, `unchanged`, `stopped` for a machine that is off, whose choice waits for a watched refresh once it runs,
// or `failed` for one that could not be read or did not take it, with its `code` when the failure is a declared one.
export const changes = wire.list(
    wire.document('LevelChange', {
        machine: wire.text(),
        status: wire.text(),
        code: value,
    }),
);
export type Changes = Carried<typeof changes>;

// invariant: a stopped machine is not done either: starting it applies nothing (ADR-041), so its choice waits for a
// watched refresh as a failed one does.
export function undoneBy({ machines = [] }: { readonly machines?: Changes }): readonly string[] {
    return machines
        .filter((one) => one.status === 'failed' || one.status === 'stopped')
        .map((one) => one.machine);
}
export const refreshAgain =
    '`spwn settings refresh <name> --on <machine>` for each, once it runs and what its `code` says is solved';
const device = wire.document('DeviceLevel', { device: wire.text(), value, with: value });
const machine = wire.document('MachineLevel', {
    machine: wire.text(),
    device: wire.text(),
    value,
    resolved: value,
    from: wire.text(),
    pending: wire.sometimes(wire.bool()),
    unknown: wire.sometimes(wire.bool()),
});
const setting = wire.document('SettingLevel', {
    name: wire.text(),
    all: value,
    devices: wire.list(device),
    machines: wire.list(machine),
});
const sources = wire.list(wire.text());
const answer = wire.document('Levels', {
    settings: wire.list(setting),
    unread: wire.sometimes(sources),
});
export type Levels = Carried<typeof answer>;
const inputs = {
    name: { how: 'argument-optional', help: 'one public setting, or every setting when omitted' },
} as const;
// value: how long the levels are worth showing: until an act that sets one, makes or drops a machine, or changes the
// plugins that give the settings. A plugin or a Machinefile edited by hand is no act, so six minutes at most.
export const levels: Reads<typeof inputs, Levels> = {
    answers: answer,
    inputs,
    errors: [unknownSetting, badLevel, storeFailed],
    fresh: {
        after: [
            'settings.*',
            'machines.*',
            'machinefile.*',
            'library.*',
            'sources.*',
            'plugins.*',
            'devices.*',
            'extensions.*',
            'memory.reset',
            'needs.fix',
            'setup.init',
        ],
        most: 360,
    },
    name: 'settings.levels',
    mark: 'reads',
    far: true,
    example: 'settings levels timezone',
    scope: 'never',
    summary: 'Show each public choice, the level it comes from and pending changes.',
};
const one = {
    name: { how: 'argument', help: 'the public setting to read and bring up to date' },
} as const;
const refreshed = wire.document('SettingRefresh', { machines: changes });
export const refresh: Plans<typeof one, Carried<typeof refreshed>> = {
    answers: refreshed,
    inputs: one,
    errors: [
        unknownSetting,
        badLevel,
        storeFailed,
        levelUnwatched,
        notSet,
        notApplied,
        adminStep,
        notHere,
        badValue,
        noHome,
        ownersBlock,
        deletedBlock,
        damaged,
    ],
    name: 'settings.refresh',
    mark: 'plans',
    far: true,
    example: 'settings refresh timezone --on dev',
    scope: 'never',
    summary: 'Read a machine’s setting and apply its pending level while you watch.',
    undone: undoneIn(refreshed, refreshAgain, undoneBy),
};
