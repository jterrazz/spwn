import {
    atLeast,
    effect,
    enumOf,
    list,
    object,
    optional,
    required,
    unique,
} from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';

// value: the manager an app is installed by on a system where nothing of it is there.
export type Preferred = { readonly linux?: 'mise' | 'script'; readonly macos?: 'brew' };

// value: a manager a plugin brings once its app is installed, by the keys of `install:` it then answers to.
export type Manager = {
    readonly keys: readonly Managed[];
};

// value: a key of `install:` a manager plugin may bring.
export type Managed = 'apt' | 'brew' | 'bun' | 'cask' | 'mas' | 'mise' | 'uv';

const onLinux: Type<'mise' | 'script'> = enumOf(
    { says: 'mise', value: 'mise' },
    { says: 'the script the plugin carries', value: 'script' },
);
const onMac: Type<'brew'> = enumOf({ says: 'the formulae of Homebrew', value: 'brew' });

export const preferred: Type<Preferred> = object(
    'a preference',
    'The manager that installs the app on a system, among those its `install:` names.',
    {
        linux: optional(onLinux, 'The manager that installs it on Linux.', effect),
        macos: optional(onMac, 'The manager that installs it on a Mac.', effect),
    },
);

const managed: Type<Managed> = enumOf(
    { says: 'apt', value: 'apt' },
    { says: 'the formulae of Homebrew', value: 'brew' },
    { says: 'the casks of Homebrew', value: 'cask' },
    { says: 'the App Store, through mas', value: 'mas' },
    { says: 'Bun', value: 'bun' },
    { says: 'uv', value: 'uv' },
    { says: 'mise', value: 'mise' },
);

const keys: Type<readonly Managed[]> = list(managed, atLeast(1), unique());

export const manager: Type<Manager> = object(
    'a manager',
    'The manager a plugin brings: the keys of `install:` the machine answers to once its app is installed.',
    {
        keys: required(keys, 'The keys of `install:` it answers to.', effect),
    },
);
