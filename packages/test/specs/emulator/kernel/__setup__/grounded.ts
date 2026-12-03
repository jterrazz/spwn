import type { Machine } from '@spwn/test/double';

import { messageOf, RefusedError } from '../../../../double/src/refused.ts';

export const owner = { gid: 20, uid: 501, umask: 0o022 };

// value: each system with the folder a run stands in, under its sticky temporary folder, and its O_TRUNC, a flag no
// kernel case names; its name is the one of its service in the kernel specification.
export const systems = [
    { name: 'linux', root: '/tmp/spwn-r', sticky: '/tmp', truncate: 0o1000 },
    { name: 'darwin', root: '/private/tmp/spwn-r', sticky: '/private/tmp', truncate: 0x4_00 },
] as const;

export type System = (typeof systems)[number];

// value: the machines the kernel specification hands a chain, one per system.
export interface Machines {
    readonly darwin: Machine;
    readonly linux: Machine;
}

// value: the machine of a system laid for one account, a file and a pipe in its folder, a process of that account with
// the emulated door loaded, and its folder and the sticky temporary folder held.
export async function grounded(at: System, machines: Machines) {
    const machine = machines[at.name];
    machine.lay(at.root, { file: { file: 'held' }, pipe: { fifo: true } }, owner);
    machine.lay(`${at.root}-door`, {}, owner);
    const kernel = machine.process(owner);
    const carried = await kernel.boot.carried();
    const written = await kernel.boot.openExclusive(`${at.root}-door/door`, 0o600);
    if ('errno' in carried || 'errno' in written) {
        throw new Error('the emulated door could not be written');
    }
    await kernel.boot.write(written.value, carried.value.bytes, 0);
    const told = await kernel.boot.load(written.value, `${at.root}-door/door`);
    const held = await kernel.boot.openFolder(at.root);
    const sticky = await kernel.boot.openFolder(at.sticky);
    if (!('door' in told) || 'errno' in held || 'errno' in sticky) {
        throw new Error('the emulated door did not load');
    }
    return { door: told.door, held: held.value, kernel, machine, sticky: sticky.value };
}

// value: how a call ended: `refused` when refused as no case proves it, `refused: <words>` for another refusal of the
// emulator, `thrown: <words>` for any other error, or `answered`.
export async function ending(call: () => unknown): Promise<string> {
    try {
        await call();
        return 'answered';
    } catch (error) {
        const words = messageOf(error);
        if (!(error instanceof RefusedError)) {
            return `thrown: ${words}`;
        }
        return words.startsWith('nobody has proven what a kernel answers to ')
            ? 'refused'
            : `refused: ${words}`;
    }
}
