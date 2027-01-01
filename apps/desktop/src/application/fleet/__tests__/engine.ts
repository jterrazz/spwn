import type { Call, Device, LibraryEntry, Machine, MachineMachinefile } from '../model.ts';
import { UNSERVED } from '../read.ts';
import type { View } from '../viewed.ts';

// value: a machine as the engine serves it: its identity, its device, its power and the Machinefile it follows.
function machine(id: string): Machine {
    return {
        address: UNSERVED,
        agent: UNSERVED,
        colour: UNSERVED,
        cpu: UNSERVED,
        cpus: UNSERVED,
        device: 'mac-mini',
        disk: UNSERVED,
        diskFree: UNSERVED,
        id,
        ip: UNSERVED,
        life: UNSERVED,
        machinefile: 'webdev',
        memory: UNSERVED,
        name: id,
        power: 'running',
        purpose: UNSERVED,
        system: UNSERVED,
        up: UNSERVED,
    };
}

const device: Device = {
    address: UNSERVED,
    cpu: UNSERVED,
    cpus: UNSERVED,
    disk: UNSERVED,
    diskFree: UNSERVED,
    id: 'mac-mini',
    kept: UNSERVED,
    lastSeen: UNSERVED,
    local: true,
    machinefile: UNSERVED,
    machines: [machine('domekitchen-linux'), machine('studio-web')],
    memory: UNSERVED,
    model: UNSERVED,
    name: 'Mac mini',
    purpose: UNSERVED,
    reach: UNSERVED,
    system: UNSERVED,
    up: UNSERVED,
    version: UNSERVED,
};

const webdev: LibraryEntry = {
    accounts: UNSERVED,
    disk: UNSERVED,
    file: '@spwn/webdev',
    folders: UNSERVED,
    icon: UNSERVED,
    id: 'webdev',
    kind: 'machine',
    life: UNSERVED,
    memory: UNSERVED,
    name: 'Web development',
    programs: UNSERVED,
    proof: UNSERVED,
    sentence: 'A Linux machine for the web.',
    shipped: UNSERVED,
    source: 'library',
    system: UNSERVED,
    tags: UNSERVED,
    work: UNSERVED,
};

export const unservedFile = (id: string): MachineMachinefile => ({
    checks: UNSERVED,
    drift: UNSERVED,
    extras: UNSERVED,
    file: UNSERVED,
    machine: id,
    matches: UNSERVED,
    source: UNSERVED,
});

// value: the fleet as the engine source leaves it: every size, drift, leftover, retention and usual length unserved.
export const engine: View = {
    devices: [device],
    images: [
        { name: 'an-image', size: UNSERVED, state: 'here', system: 'macOS', usedBy: UNSERVED },
    ],
    leftovers: UNSERVED,
    library: [webdev],
    machinefiles: {
        'domekitchen-linux': unservedFile('domekitchen-linux'),
        'studio-web': unservedFile('studio-web'),
    },
    now: Date.parse('2026-12-13T10:00:00Z'),
    operations: [],
    usual: () => UNSERVED,
};

export const call = (name: string, inputs: Call['inputs']): Call => ({ inputs, name });

// value: every act the table words, in each of its forms.
export const CALLS: readonly Call[] = [
    call('accounts.sign-in', { account: 'github', on: 'domekitchen-linux' }),
    call('accounts.sign-out', { account: 'github', on: 'domekitchen-linux' }),
    call('automations.remove', { label: 'com.example.sync', on: 'domekitchen-linux' }),
    call('extensions.off', { extension: 'storage', on: 'domekitchen-linux' }),
    call('extensions.on', { extension: 'storage', on: 'domekitchen-linux' }),
    call('extensions.unset', { extension: 'storage', on: 'domekitchen-linux' }),
    call('plugins.update', { on: 'domekitchen-linux', plugin: '@spwn/node' }),
    call('ports.unshare', { on: 'domekitchen-linux', port: '3100' }),
    call('storage.free', { device: 'domekitchen-linux' }),
    call('storage.free', { device: 'mac-mini', folder: '.cache' }),
    call('storage.move', { on: 'domekitchen-linux', plugin: 'npm' }),
    call('awake.keep', { device: 'mac-mini', for: '4h' }),
    call('awake.off', { device: 'mac-mini' }),
    call('servers.disable', { machine: 'domekitchen-linux' }),
    call('servers.enable', { machine: 'domekitchen-linux' }),
    call('checks.run', { machine: 'domekitchen-linux' }),
    call('checks.run', { machine: 'domekitchen-linux', only: 'p:node' }),
    call('devices.forget', { device: 'mac-mini' }),
    call('devices.link', { name: 'mini' }),
    call('devices.reach', { device: 'mac-mini' }),
    call('images.delete', { image: 'an-image' }),
    call('images.update', { image: 'an-image' }),
    call('machinefile.apply', { machines: ['domekitchen-linux'] }),
    call('machinefile.apply', { machines: ['domekitchen-linux', 'studio-web'] }),
    call('machinefile.apply', { machinefile: 'webdev' }),
    call('machinefile.apply', { keep: 'htop', machines: ['domekitchen-linux'] }),
    call('machinefile.apply', { machines: ['domekitchen-linux'], remove: 'htop' }),
    call('machines.delete', { name: 'domekitchen-linux' }),
    call('machines.edit', { machine: 'domekitchen-linux', name: 'Kitchen' }),
    call('machines.keep', { machine: 'domekitchen-linux' }),
    call('machines.rebuild', { machine: 'domekitchen-linux' }),
    call('machines.restart', { name: 'domekitchen-linux' }),
    call('machines.start', { name: 'domekitchen-linux' }),
    call('machines.stop', { names: ['domekitchen-linux'] }),
    call('machines.stop', { names: ['domekitchen-linux', 'studio-web'] }),
    call('operations.cancel', { id: '0f3a' }),
    call('rules.choose', { rule: 'difference', machine: 'domekitchen-linux', choice: 'off' }),
    call('rules.choose', { rule: 'difference', machine: 'domekitchen-linux', choice: 'inherit' }),
    call('rules.disable', { rule: '1' }),
    call('rules.enable', { rule: '1' }),
    call('settings.refresh', { name: 'timezone', machine: 'domekitchen-linux' }),
    call('settings.set', { for: 'all', name: 'awake', value: 'on' }),
    call('settings.unset', { for: 'all', name: 'timezone' }),
    call('sources.remove', { name: 'fleet' }),
    call('sources.update', { name: 'fleet' }),
    call('storage.free', { device: 'mac-mini', image: 'an-image', leftovers: 'yes' }),
    call('storage.free', { device: 'domekitchen-linux', need: 'n1' }),
    call('upkeep.set', { at: '03:00' }),
];
