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
        user: UNSERVED,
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
    machines: [machine('development-linux'), machine('studio-web')],
    memory: UNSERVED,
    model: UNSERVED,
    name: 'Mac mini',
    purpose: UNSERVED,
    reach: UNSERVED,
    system: UNSERVED,
    up: UNSERVED,
    user: UNSERVED,
    version: UNSERVED,
};

const webdev: LibraryEntry = {
    accounts: UNSERVED,
    disk: UNSERVED,
    file: '@spwn/webdev',
    folders: UNSERVED,
    guardrails: UNSERVED,
    icon: UNSERVED,
    id: 'webdev',
    kind: 'machine',
    licence: UNSERVED,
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
        'development-linux': unservedFile('development-linux'),
        'studio-web': unservedFile('studio-web'),
    },
    now: Date.parse('2026-12-13T10:00:00Z'),
    operations: [],
    usual: () => UNSERVED,
};

export const call = (name: string, inputs: Call['inputs']): Call => ({ inputs, name });

// value: every act the table words, in each of its forms.
export const CALLS: readonly Call[] = [
    call('accounts.sign-in', { account: 'github', on: 'development-linux' }),
    call('accounts.sign-out', { account: 'github', on: 'development-linux' }),
    call('automations.remove', { label: 'com.example.sync', on: 'development-linux' }),
    call('extensions.off', { extension: 'storage', on: 'development-linux' }),
    call('extensions.on', { extension: 'storage', on: 'development-linux' }),
    call('extensions.unset', { extension: 'storage', on: 'development-linux' }),
    call('plugins.update', { on: 'development-linux', plugin: '@spwn/node' }),
    call('ports.unshare', { on: 'development-linux', port: '3100' }),
    call('storage.free', { device: 'development-linux' }),
    call('storage.free', { device: 'mac-mini', folder: '.cache' }),
    call('storage.move', { on: 'development-linux', plugin: 'npm' }),
    call('awake.keep', { device: 'mac-mini', for: '4h' }),
    call('awake.off', { device: 'mac-mini' }),
    call('servers.enable', { machine: 'development-linux' }),
    call('checks.run', { machine: 'development-linux' }),
    call('checks.run', { machine: 'development-linux', only: 'p:node' }),
    call('devices.forget', { device: 'mac-mini' }),
    call('devices.link', { name: 'mini' }),
    call('devices.reach', { device: 'mac-mini' }),
    call('images.delete', { image: 'an-image' }),
    call('images.update', { image: 'an-image' }),
    call('machinefile.apply', { machines: ['development-linux'] }),
    call('machinefile.apply', { machines: ['development-linux', 'studio-web'] }),
    call('machinefile.apply', { machinefile: 'webdev' }),
    call('machinefile.apply', { keep: 'htop', machines: ['development-linux'] }),
    call('machinefile.apply', { machines: ['development-linux'], remove: 'htop' }),
    call('machines.delete', { name: 'development-linux' }),
    call('machines.keep', { machine: 'development-linux' }),
    call('machines.rebuild', { machine: 'development-linux' }),
    call('machines.restart', { name: 'development-linux' }),
    call('machines.start', { name: 'development-linux' }),
    call('machines.stop', { names: ['development-linux'] }),
    call('machines.stop', { names: ['development-linux', 'studio-web'] }),
    call('operations.cancel', { id: '0f3a' }),
    call('rules.choose', { rule: 'difference', machine: 'development-linux', choice: 'off' }),
    call('rules.choose', { rule: 'difference', machine: 'development-linux', choice: 'inherit' }),
    call('rules.disable', { rule: '1' }),
    call('rules.enable', { rule: '1' }),
    call('settings.refresh', { name: 'timezone', machine: 'development-linux' }),
    call('settings.set', { for: 'all', name: 'awake', value: 'on' }),
    call('settings.unset', { for: 'all', name: 'timezone' }),
    call('storage.free', { device: 'mac-mini', image: 'an-image', leftovers: 'yes' }),
    call('storage.free', { device: 'development-linux', need: 'n1' }),
    call('upkeep.set', { at: '03:00' }),
];
