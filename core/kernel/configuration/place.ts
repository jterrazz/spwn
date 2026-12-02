// value: the names the program is known by on a computer, said once: the command it answers to, the folder it keeps
// its files under in each root the system gives it, the socket its engine answers on inside the folder of its state,
// the lock that says which engine holds that socket, the folder inside the folder of its data that holds the machines
// its engine runs, and the service its secrets are kept under in the keychain. None is the name of the released
// program, which keeps its own until the swap.
export const program = 'spwn-next';
export const leaf = 'spwn-next';
export const socket = 'engine.sock';
export const lock = 'engine.lock';
export const machines = 'vms';
export const keychain = 'sh.spwn.next';

// value: the roots the system gives a program in a home, by their path from it: the root of its state first, then of
// its data, its settings and its caches. A folder beside the leaf in the root of state is another program's, and so is
// the folder of its name in each root.
export const roots: readonly string[] = ['.local/state', '.local/share', '.config', '.cache'];

// value: a variable of the environment, or nothing when it is not set.
export type Variable = (name: string) => string | undefined;

// invariant: a home is written clean when it is absolute and holds no empty, `.` or `..` step and no slash at its end,
// as Go's `filepath.Clean` would leave it.
function clean(home: string): boolean {
    if (home === '/') {
        return true;
    }
    const steps = home.split('/').slice(1);
    return home.startsWith('/') && steps.every((step) => step !== '' && step !== '.' && step !== '..');
}

function placed(variable: Variable, root: string): string {
    const home = variable('HOME');
    return home !== undefined && clean(home) ? `${home === '/' ? '' : home}/.local/${root}/${leaf}` : '';
}

// invariant: the folder of the program's state is the leaf under `.local/state` in the home, and the home alone
// places it: no other variable moves it. A home that is not absolute, or not written clean, gives none.
export function state(variable: Variable): string {
    return placed(variable, 'state');
}

// invariant: the folder of the program's data, which holds the folder of the machines its engine runs, is the leaf
// under `.local/share` in the home, placed as the state is: by the home alone.
export function data(variable: Variable): string {
    return placed(variable, 'share');
}

// invariant: the login keychain of the account a Mac runs the program as is the file macOS keeps under its home,
// placed by the home alone, as the state is: a home that is not absolute, or not written clean, gives none.
export function loginKeychain(variable: Variable): string {
    const home = variable('HOME');
    return home !== undefined && clean(home)
        ? `${home === '/' ? '' : home}/Library/Keychains/login.keychain-db`
        : '';
}

// value: the preferences file of the owner, said from his home: under the leaf of `.config`, his file, which the
// program reads and never writes.
export function preferences(): string {
    return `.config/${leaf}/preferences.yaml`;
}
