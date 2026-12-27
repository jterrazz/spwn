import { bindPlan } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { clean, loginKeychain } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Files } from '../../../system/contract/files.ts';
import type { FieldDoor, KeychainDoor, Runner } from '../../../system/contract/local.ts';
import { keychainFile, sheet, typedIn } from '../../../vault/composition.ts';
import type { Field, Keychain, Presence } from '../../../vault/composition.ts';
import { uninstallOf } from '../../contract/uninstall.ts';
import type { Whose } from './owned.ts';
import { uninstall } from './uninstall.ts';
import type { Apps, Install } from './uninstall.ts';
import { uninstallPlan, uninstallSeen } from './uninstalled.ts';

// value: the keychain in a file, the login keychain the engine opens, reached through the door's keychain acts alone.
export function loginOf(door: KeychainDoor): (file: string) => Keychain {
    return (file) => keychainFile(door, file);
}

// value: the sheet of this Mac that asks its owner, Touch ID or the account's password, through the door to its
// programs.
export function sheetOf(programs: Runner): Presence {
    return sheet(programs);
}

// value: the hidden field of this Mac a value of the vault is typed in, shown through the door.
export function fieldOf(door: FieldDoor): Field {
    return typedIn(door);
}

// value: the doors to this Mac the vault is composed on, each left out where the engine is handed none.
export function vaultDoors(
    world: { readonly field?: Field; readonly presence?: Presence },
    keychain: Keychain | undefined,
): { readonly field?: Field; readonly keychain?: Keychain; readonly presence?: Presence } {
    return {
        ...(world.field === undefined ? {} : { field: world.field }),
        ...(keychain === undefined ? {} : { keychain }),
        ...(world.presence === undefined ? {} : { presence: world.presence }),
    };
}

// value: where the program is installed, as its face found it: the folder that holds its app, by its path and its
// door, the app's name there and the path of the program inside it; none for a program that runs from no app.
export type Installed = {
    readonly app: string;
    readonly apps?: Apps;
    readonly at: string;
    // value: the folder that holds the folder of the apps, which tells whether that folder is itself a link.
    readonly parent?: Files;
    readonly program: string;
    // value: whose the app is, by its signature, with every other copy of it; none takes the app as it was found.
    readonly whose?: (context: Context) => Promise<Whose>;
};

// value: the process the program runs in, as an uninstall asks it: whether an engine answers on its socket.
export type Answering = { readonly answers: () => boolean };

// invariant: with no process handed, the program is the engine that answers, so an uninstall is refused: only a
// process that says no engine answers lets one run.
const answering: Answering = { answers: () => true };

// value: the home of the account as the engine is handed it: its path, and the door opened on it when it is first
// asked.
// The folder that holds it is asked the same way, which tells whether the home is itself a link.
export type Home = {
    readonly files: () => Promise<Files>;
    readonly parent?: () => Promise<Files>;
    readonly path: string;
};

// value: what the engine is handed that its keychain and its uninstall read: the keychain, the login keychain in a
// file, the home, where the program is installed and the process it runs in.
export type Given = {
    readonly home?: Home;
    readonly install?: Installed;
    readonly keychain?: Keychain;
    readonly login?: (file: string) => Keychain;
    readonly process?: Answering;
};

// invariant: the keychain handed is the vault's; with none, the login keychain of the home the engine is handed, and
// only of a home that is a whole path written clean, so no keychain is reached under a home that names none or names
// it in part.
export function keychainOf(given: Given): Keychain | undefined {
    const home = given.home?.path ?? '';
    if (given.keychain !== undefined || given.login === undefined || !clean(home)) {
        return given.keychain;
    }
    const file = loginKeychain((name) => (name === 'HOME' ? home : undefined));
    return file === '' ? undefined : given.login(file);
}

// value: the memory's forgetting of the keychain's items on a fresh start, the vault's, asked when the vault is
// composed; none on a Mac with no keychain.
export function forgettingOf(
    keychain: Keychain | undefined,
    vault: () => { readonly forget: (context: Context) => Promise<number> },
): { readonly forget?: (context: Context) => Promise<number> } {
    return keychain === undefined
        ? {}
        : { forget: async (context: Context) => await vault().forget(context) };
}

// value: where nothing is installed: no folder of apps, no app, no program.
const nowhere: Installed = { app: '', at: '', program: '' };

// invariant: the home is reached only when its path is whole and clean, and the owner's ssh configuration only by
// the path of `.ssh/config` in that home; a home handed any other way is not reached and is said so, for the uninstall
// refuses it.
function homeOf(
    home: Home | undefined,
): Pick<Install, 'his' | 'home' | 'homeParent' | 'path' | 'whole'> {
    if (home === undefined) {
        return { his: '', home: undefined, homeParent: undefined, path: '', whole: true };
    }
    if (!clean(home.path)) {
        return { his: '', home: undefined, homeParent: undefined, path: home.path, whole: false };
    }
    return {
        his: `${home.path === '/' ? '' : home.path}/.ssh/config`,
        home: home.files,
        homeParent: home.parent,
        path: home.path,
        whole: true,
    };
}

// invariant: the uninstall reaches the home only through the door it is handed on it, and an engine composed with no
// process is taken as the engine that answers.
export function uninstallCalls(
    given: Given,
    forget: (context: Context) => Promise<number>,
    unled: ((context: Context) => Promise<void>) | undefined,
): readonly Handler[] {
    const installed = given.install ?? nowhere;
    const install: Install = {
        answers: () => (given.process ?? answering).answers(),
        app: installed.app,
        apps: installed.apps,
        appsParent: installed.parent,
        at: installed.at,
        forget,
        program: installed.program,
        unled,
        whose: installed.whose,
        ...homeOf(given.home),
    };
    return [
        bindPlan(
            uninstallOf,
            async (context) => await uninstall(context, install),
            async (context) => await uninstallPlan(context, install),
            async (context) => await uninstallSeen(context, install),
        ),
    ];
}
