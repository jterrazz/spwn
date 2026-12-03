import { bindPlan } from '../../../../kernel/call/call.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { clean, loginKeychain } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Files } from '../../../system/contract/files.ts';
import type { Runner } from '../../../system/contract/local.ts';
import { keychainFile, sheet } from '../../../vault/composition.ts';
import type { Keychain, Presence } from '../../../vault/composition.ts';
import { uninstallOf } from '../../contract/uninstall.ts';
import { uninstall, uninstallPlan } from './uninstall.ts';

// value: the keychain in a file, the login keychain the engine opens, reached by `security` through the door to the
// programs of this Mac.
export function loginOf(programs: Runner): (file: string) => Keychain {
    return (file) => keychainFile(programs, file);
}

// value: the sheet of this Mac that asks its owner, Touch ID or the account's password, through the door to its
// programs.
export function sheetOf(programs: Runner): Presence {
    return sheet(programs);
}

// value: where the program is installed, as its face found it: the folder that holds its app, by its path and its
// door, the app's name there and the path of the program inside it; none for a program that runs from no app.
export type Installed = {
    readonly app: string;
    readonly apps?: Files;
    readonly at: string;
    readonly program: string;
};

// value: the process the program runs in, as an uninstall asks it: whether an engine answers on its socket.
export type Answering = { readonly answers: () => boolean };

// invariant: with no process handed, the program is the engine that answers, so an uninstall is refused: only a
// process that says no engine answers lets one run.
const answering: Answering = { answers: () => true };

// invariant: the keychain handed is the vault's; with none, the login keychain of the home the engine is handed, and
// only of a home that is a whole path written clean, so no keychain is reached under a home that names none or names
// it in part.
export function keychainOf(
    keychain: Keychain | undefined,
    login: ((file: string) => Keychain) | undefined,
    home: string,
): Keychain | undefined {
    if (keychain !== undefined || login === undefined || !clean(home)) {
        return keychain;
    }
    const file = loginKeychain((name) => (name === 'HOME' ? home : undefined));
    return file === '' ? undefined : login(file);
}

// value: what the engine hands its uninstall: where the program is installed, the process, the home by its path and
// the door on it, the vault's forgetting, and the taking back of its block from the owner's ssh configuration.
export type Uninstalled = {
    readonly forget: (context: Context) => Promise<number>;
    readonly home?: { readonly files: () => Promise<Files>; readonly path: string };
    readonly install?: Installed;
    readonly process?: Answering;
    readonly unled?: (context: Context) => Promise<void>;
};

// invariant: the uninstall reaches the home only through the door it is handed on it, and the owner's ssh
// configuration only by the path of `.ssh/config` in that home, a whole path.
export function uninstallCalls(given: Uninstalled): readonly Handler[] {
    const path = given.home?.path ?? '';
    const install = {
        answers: (given.process ?? answering).answers,
        app: given.install?.app ?? '',
        at: given.install?.at ?? '',
        forget: given.forget,
        his: clean(path) ? `${path === '/' ? '' : path}/.ssh/config` : '',
        path,
        program: given.install?.program ?? '',
        ...(given.install?.apps === undefined ? {} : { apps: given.install.apps }),
        ...(given.home === undefined || !clean(path) ? {} : { home: given.home.files }),
        ...(given.unled === undefined ? {} : { unled: given.unled }),
    };
    return [
        bindPlan(
            uninstallOf,
            async (context) => await uninstall(context, install),
            async () => await Promise.resolve(uninstallPlan(install)),
        ),
    ];
}
