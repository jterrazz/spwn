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

export type Listed = {
    Name: string;
    ThisMac?: boolean | undefined;
    VMs?: null | readonly { Name: string }[] | undefined;
};

function vmOf(mac: MachinesMacView, name: string): Found | undefined {
    const vm = (mac.VMs ?? []).find((candidate) => candidate.Name === name);
    return vm ? { mac, vm } : undefined;
}

// invariant: a machine is found as the engine resolves its address: a Mac by its name; `<vm>.<computer>` as that VM of
// invariant: that Mac and no other; a bare name as this Mac's own VM first, else the one other Mac's VM that bears it,
// invariant: and as nothing when two other Macs hold it. Never the first match in list order.
export function findMachine(macs: readonly MachinesMacView[], name: string): Found | undefined {
    const computer = macs.find((mac) => mac.Name === name);
    if (computer) {
        return { mac: computer };
    }
    const seam = name.indexOf(SEAM);
    if (seam !== -1) {
        const on = macs.find((mac) => mac.Name === name.slice(seam + 1));
        return on ? vmOf(on, name.slice(0, seam)) : undefined;
    }
    const held = macs.flatMap((mac) => vmOf(mac, name) ?? []);
    return held.find((found) => found.mac.ThisMac) ?? (held.length === 1 ? held[0] : undefined);
}

// invariant: the name a VM's row is keyed and routed by: its bare name where that finds this very VM, else its address,
// invariant: `<vm>.<computer>`, so two VMs of one name are two rows that each open their own.
export function machineKeyOf(macs: readonly Listed[], mac: Listed, vm: string): string {
    const holders = macs.filter((one) => (one.VMs ?? []).some((held) => held.Name === vm));
    const bare =
        !macs.some((one) => one.Name === vm) && (mac.ThisMac === true || holders.length === 1);
    return bare ? vm : `${vm}${SEAM}${mac.Name}`;
}

// invariant: the name a call's INPUT carries for a VM, asked of this Mac's engine: its bare name for this Mac's own,
// invariant: its address for another Mac's, which the engine resolves as `--on` would and never as this Mac's VM.
export function addressOf(found: Found): string {
    if (!found.vm) {
        return found.mac.Name;
    }
    return found.mac.ThisMac ? found.vm.Name : `${found.vm.Name}${SEAM}${found.mac.Name}`;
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
