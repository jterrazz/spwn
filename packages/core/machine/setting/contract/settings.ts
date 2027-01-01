import type { InputOf, Plans, Reads } from '../../../kernel/call/call.ts';
import { undoneIn } from '../../../kernel/call/undone.ts';
import { needed } from '../../../kernel/confirmation/confirmation.ts';
import { wire } from '../../../kernel/schema/schema.ts';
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
import { changes, refreshAgain, switches, undoneBy } from './levels.ts';
import type { Changes } from './levels.ts';

export type Setting = { readonly machine: string; readonly name: string; readonly value: string };

const setting = wire.document('Setting', {
    machine: wire.text(),
    name: wire.text(),
    value: wire.text(),
});

export type Applied = {
    readonly machine: string;
    readonly name: string;
    readonly value: string;
    readonly effect: string;
    readonly machines?: Changes;
};

const applied = wire.document('SettingApplied', {
    machine: wire.text(),
    name: wire.text(),
    value: wire.text(),
    effect: wire.text(),
    machines: wire.sometimes(changes),
});

export type Cleared = {
    readonly machine: string;
    readonly name: string;
    readonly effect: string;
    readonly machines?: Changes;
};

const cleared = wire.document('SettingCleared', {
    machine: wire.text(),
    name: wire.text(),
    effect: wire.text(),
    machines: wire.sometimes(changes),
});

const setInput = {
    name: { help: 'the setting', how: 'argument' },
    value: { help: 'the value it takes', how: 'argument' },
} as const;

const nameInput = { name: { help: 'the setting', how: 'argument' } } as const;

export type SetInput = InputOf<typeof setInput>;
export type NameInput = InputOf<typeof nameInput>;

export const singleSet: Plans<typeof setInput, Applied> = {
    answers: applied,
    errors: [
        unknownSetting,
        badValue,
        notApplied,
        notHere,
        adminStep,
        noHome,
        ownersBlock,
        deletedBlock,
        damaged,
        storeFailed,
    ],
    example: 'settings set timezone utc --on dev',
    far: true,
    inputs: setInput,
    mark: 'plans',
    name: 'settings.set',
    scope: 'never',
    summary: 'Set a setting on a machine, and say what it did.',
};

export const get: Reads<typeof nameInput, Setting> = {
    answers: setting,
    errors: [unknownSetting, notSet, storeFailed],
    example: 'settings show timezone --on dev',
    far: true,
    inputs: nameInput,
    mark: 'reads',
    name: 'settings.show',
    scope: 'never',
    summary: 'Read the value a setting has on a machine.',
};

function takenBack(input: NameInput): { readonly consequence: string } {
    return {
        consequence: `the setting ${input.name} on the machine, taken back as far as it is still exactly Spwn's`,
    };
}

export const singleUnset: Plans<typeof nameInput, Cleared> = {
    answers: cleared,
    confirm: takenBack,
    errors: [unknownSetting, notSet, notApplied, notHere, adminStep, noHome, damaged, storeFailed],
    example: 'settings unset timezone --on dev --yes',
    far: true,
    inputs: nameInput,
    mark: 'plans',
    name: 'settings.unset',
    scope: 'never',
    summary: 'Take a setting back from a machine, and say what was undone.',
};

const settingInputs = { ...setInput, ...switches };
const takingInputs = {
    ...nameInput,
    ...switches,
    seen: {
        how: 'flag',
        held: 'optional',
        help: 'the digest shown for this level removal, required with --yes',
    },
} as const;
export type Scope = Omit<InputOf<typeof takingInputs>, 'seen'>;
export type Removal = InputOf<typeof takingInputs>;
export const set: Plans<typeof settingInputs, Applied> = {
    ...singleSet,
    inputs: settingInputs,
    errors: [...singleSet.errors, badLevel, levelUnwatched],
    undone: undoneIn(applied, refreshAgain, undoneBy),
};
export const unset: Plans<typeof takingInputs, Cleared> = {
    ...singleUnset,
    inputs: takingInputs,
    confirm: (input) =>
        input.all === 'true' || input['with-machines'] === 'true'
            ? {
                  consequence: `remove the level for ${input.name}. Each machine below falls back to the level above, or loses the value`,
              }
            : takenBack(input),
    errors: [
        ...singleUnset.errors,
        needed,
        badLevel,
        levelUnwatched,
        badValue,
        ownersBlock,
        deletedBlock,
    ],
    undone: undoneIn(cleared, refreshAgain, undoneBy),
};
