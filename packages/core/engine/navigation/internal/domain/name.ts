import { machinePlace, machines } from '../../../../kernel/page/navigation.ts';

// value: the first page of the tree, where the tree of a machine goes back to.
export const first = `${machines}/overview`;

// invariant: a page is named once, here: `machine/<machine>/<id>`; a face holds it and never forms one.
export function named(machine: string, id: string): string {
    return `${machinePlace(machine)}/${id}`;
}

// invariant: a page of every machine is named once, here: `machine/<id>`, beside the machines, never under one.
export function fleet(id: string): string {
    return `${machines}/${id}`;
}

// value: the id the name of a page of every machine holds; false for any other name.
export function fleetParsed(name: string): readonly [id: string, known: boolean] {
    const [root = '', id = '', ...rest] = name.split('/');
    if (rest.length > 0 || root !== machines || id === '') {
        return ['', false];
    }
    return [id, true];
}

// invariant: a thing a page of every machine opens is named `machine/<id>/<what>`, `<what>` two names at least, so a
// name no longer than a page of a machine is never one; a name that is empty, `.` or `..` is no part of it.
export function openedParsed(name: string): readonly [id: string, opened: string, known: boolean] {
    const [root = '', id = '', ...rest] = name.split('/');
    const sound = rest.every((one) => one !== '' && one !== '.' && one !== '..');
    if (rest.length < 2 || !sound || root !== machines || id === '') {
        return ['', '', false];
    }
    return [id, rest.join('/'), true];
}

// value: the machine and the id a name of a page holds; false for a name this build did not write.
export function parsed(name: string): readonly [machine: string, id: string, known: boolean] {
    const [root = '', machine = '', id = '', ...rest] = name.split('/');
    if (rest.length > 0 || root !== machines || machine === '' || id === '') {
        return ['', '', false];
    }
    return [machine, id, true];
}
