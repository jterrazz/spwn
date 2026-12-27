import { machinePlace, machines } from '../../../../kernel/page/navigation.ts';

// value: the first page of the space every machine is listed in, where the tree of a machine goes back to.
export const first = `${machines}/overview`;

// invariant: a page is named once, here: `machine/<machine>/<id>`; a face holds it and never forms one.
export function named(machine: string, id: string): string {
    return `${machinePlace(machine)}/${id}`;
}

// invariant: a page of every machine is named once, here: `<space>/<id>`, beside the machines, never under one.
export function fleet(space: string, id: string): string {
    return `${space}/${id}`;
}

// value: the space and the id the name of a page of every machine holds; false for any other name.
export function fleetParsed(name: string): readonly [space: string, id: string, known: boolean] {
    const [space = '', id = '', ...rest] = name.split('/');
    if (rest.length > 0 || space === '' || id === '') {
        return ['', '', false];
    }
    return [space, id, true];
}

// invariant: a thing a page of every machine opens is named `<space>/<id>/<what>`, `<what>` two names at least, so a
// name no longer than a page of a machine is never one; a name that is empty, `.` or `..` is no part of it.
export function openedParsed(
    name: string,
): readonly [space: string, id: string, opened: string, known: boolean] {
    const [space = '', id = '', ...rest] = name.split('/');
    const sound = rest.every((one) => one !== '' && one !== '.' && one !== '..');
    if (rest.length < 2 || !sound || space === '' || id === '') {
        return ['', '', '', false];
    }
    return [space, id, rest.join('/'), true];
}

// value: the machine and the id a name of a page holds; false for a name this build did not write.
export function parsed(name: string): readonly [machine: string, id: string, known: boolean] {
    const [space = '', machine = '', id = '', ...rest] = name.split('/');
    if (rest.length > 0 || space !== machines || machine === '' || id === '') {
        return ['', '', false];
    }
    return [machine, id, true];
}
