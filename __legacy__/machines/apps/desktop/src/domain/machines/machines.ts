import type {
    MachinefileDriftInput,
    MachinesListOutput,
    MachinesMacView,
    MachinesVM,
    Target,
} from '@jterrazz/station-api';

export type Found = { mac: MachinesMacView; vm?: MachinesVM | undefined };

export function macsOf(out: MachinesListOutput | undefined): readonly MachinesMacView[] {
    return out?.All.Macs ?? [];
}

export function machineNamesOf(macs: readonly MachinesMacView[]): readonly string[] {
    return macs.flatMap((mac) => (mac.VMs ?? []).map((vm) => vm.Name));
}

const SEAM = '.';

export type Listed = { Name: string; ThisMac?: boolean | undefined };

function vmOf(mac: MachinesMacView, name: string): Found | undefined {
    const vm = (mac.VMs ?? []).find((candidate) => candidate.Name === name);
    return vm ? { mac, vm } : undefined;
}

// invariant: a machine is found as the engine resolves its address: `<vm>.<computer>` as that VM of that Mac and no
// invariant: other; a bare name as this Mac's own VM first, then a Mac by its name, else the one other Mac's VM that
// invariant: bears it, and as nothing when two other Macs hold it. Never the first match in list order.
export function findMachine(macs: readonly MachinesMacView[], name: string): Found | undefined {
    const seam = name.indexOf(SEAM);
    if (seam !== -1) {
        const on = macs.find((mac) => mac.Name === name.slice(seam + 1));
        return on ? vmOf(on, name.slice(0, seam)) : undefined;
    }
    const held = macs.flatMap((mac) => vmOf(mac, name) ?? []);
    const own = held.find((found) => found.mac.ThisMac);
    if (own) {
        return own;
    }
    const computer = macs.find((mac) => mac.Name === name);
    if (computer) {
        return { mac: computer };
    }
    return held.length === 1 ? held[0] : undefined;
}

declare const MACHINE: unique symbol;

// invariant: the one name a machine is keyed, routed and linked by. It is a type of its own, made by `machineKey` from
// invariant: the machine itself or by `keyTyped` from a text that came from outside, so a link built from a bare name
// invariant: does not compile: a page opened on another Mac's VM cannot slide to this Mac's VM of the same name.
export type MachineKey = string & { readonly [MACHINE]: true };

// invariant: a machine's key: a Mac's name, this Mac's VM's bare name, and another Mac's VM's address,
// invariant: `<vm>.<computer>`, whether or not another machine bears the name: two VMs of one name are two keys.
export function machineKey(mac: Listed, vm?: string): MachineKey {
    if (vm === undefined) {
        return keyTyped(mac.Name);
    }
    return keyTyped(mac.ThisMac === true ? vm : `${vm}${SEAM}${mac.Name}`);
}

function isKey(text: string | undefined): text is MachineKey {
    return text !== undefined;
}

// invariant: the key of a text from outside the window's own rows (a link, a remembered route, a name the engine gave),
// invariant: read as the engine reads an address, this Mac's VM first, and settled on the key of what it finds.
export function keyTyped(text: string): MachineKey {
    if (!isKey(text)) {
        throw new TypeError('a machine key is a text');
    }
    return text;
}

// value: the key a text finds, the one its machine's own row bears; none when it finds no machine.
export function keyFound(macs: readonly MachinesMacView[], text: string): MachineKey | undefined {
    const found = findMachine(macs, text);
    return found && machineKey(found.mac, found.vm?.Name);
}

// invariant: the name a call's INPUT carries, asked of this Mac's engine: the machine's key, resolved as `--on` would.
export function addressOf(found: Found): string {
    return machineKey(found.mac, found.vm?.Name);
}

export function isStopped(vm: Pick<MachinesVM, 'State'>): boolean {
    return vm.State === 'stopped';
}

export function isRunning(vm: Pick<MachinesVM, 'State'>): boolean {
    return vm.State === 'running';
}

// invariant: the engine a read or a gesture is sent to: a VM's own, else a Mac's by name; this Mac's is the one the
// invariant: socket reaches, so it takes no target, and a read of it is the same request whichever page asks it. A VM
// invariant: of another Mac always goes with its computer: its bare name could be this Mac's VM of that name.
export function targetOf(found: Found): Target | undefined {
    if (found.vm) {
        return found.mac.ThisMac
            ? { name: found.vm.Name }
            : { name: found.vm.Name, on: found.mac.Name };
    }
    return found.mac.ThisMac ? undefined : { name: found.mac.Name };
}

// invariant: a drift is asked of this Mac's engine with the machine in its input and no target: a target would run it
// invariant: inside the machine, where a VM's Mac's shares do not read; this Mac is the input left empty.
export function driftAsked(found: Found): MachinefileDriftInput {
    if (found.vm) {
        return { Machine: addressOf(found) };
    }
    return found.mac.ThisMac ? {} : { Machine: found.mac.Name };
}
