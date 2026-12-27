import { leaf, machines } from '../../../../../kernel/configuration/place.ts';
import { unbooted } from '../../../contract/modes.ts';

// invariant: every run of `tart` is told where its guests are by TART_HOME, set here and only here, to the folder of
// the engine's own machines inside the engine's own folder of data: never inherited from the engine, never the folder
// `tart` takes when it is not told, so no run of this engine reaches a guest of another folder. A folder of data that
// is not absolute, not written clean, or not the engine's own leaf is refused before any run.
const variable = 'TART_HOME';

// value: the folders a run of `tart` finds the system's own programs in, none of them a folder an account writes.
export const programs = '/usr/bin:/bin:/usr/sbin:/sbin';

// value: the program that says the Mac's routes, by its absolute path.
export const route = '/sbin/route';

// value: the program that says the Mac's table of neighbours, by its absolute path.
export const neighbour = '/usr/sbin/arp';

// value: the program that lists the Mac's hardware ports, by its absolute path.
export const ports = '/usr/sbin/networksetup';

// value: the program that asks an address for an echo, by its absolute path.
export const echo = '/sbin/ping';

// value: the program that lists the runs of the computer, by its absolute path.
export const lister = '/bin/ps';

// value: whether a path is absolute and written as Go's `filepath.Clean` would leave it.
export function clean(path: string): boolean {
    if (path === '/') {
        return true;
    }
    const steps = path.split('/').slice(1);
    return (
        path.startsWith('/') && steps.every((step) => step !== '' && step !== '.' && step !== '..')
    );
}

export function home(data: string): string {
    if (!clean(data) || data.slice(data.lastIndexOf('/') + 1) !== leaf) {
        throw unbooted.of(`${data}: not the engine's own folder of data`);
    }
    return `${data}/${machines}`;
}

// invariant: a run is handed two variables and no other: the PATH of the system's own folders, and TART_HOME.
export function environment(folder: string): readonly string[] {
    return [`PATH=${programs}`, `${variable}=${folder}`];
}
