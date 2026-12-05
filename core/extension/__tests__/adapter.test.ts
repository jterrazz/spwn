import { adapted, applies, chainOf, on, resolve } from '../adapter.ts';
import { defineExtension } from '../extension.ts';
import type { Traits } from '../machine.ts';
import { machineOf } from './__setup__/machine.ts';

// value: what real machines say they are, as the engine reads them (plan amendment 159, `design/EXTENSION-ADAPTERS.md`
// section 4.2): this Mac, a macOS guest, Ubuntu 24.04, Debian 12, Rocky 9, and a Linux that says no distribution.
const thisMac: Traits = {
    arch: 'arm64',
    distro: 'macos',
    like: [],
    role: 'host',
    system: 'macos',
    version: '26.1',
};
const macGuest: Traits = { ...thisMac, role: 'guest' };
const ubuntu: Traits = {
    arch: 'aarch64',
    distro: 'ubuntu',
    like: ['debian'],
    role: 'guest',
    system: 'linux',
    version: '24.04',
};
const debian: Traits = { ...ubuntu, distro: 'debian', like: [], version: '12' };
const rocky: Traits = {
    ...ubuntu,
    distro: 'rocky',
    like: ['rhel', 'centos', 'fedora'],
    version: '9.4',
};
const bare: Traits = { ...ubuntu, distro: '', like: [], version: '' };

// value: the selector an adapter resolved is placed on, `-` where none resolved.
function placed(by: Parameters<typeof resolve>[0], facts: Traits): string {
    const found = resolve(by, facts);
    if (found === undefined) {
        return '-';
    }
    return found.on.role === undefined ? found.on.system : `${found.on.system}.${found.on.role}`;
}

// value: what defining an extension that adapts `by` was refused with, empty when it was not.
function refusal(by: Parameters<typeof adapted>[1]): string {
    try {
        defineExtension({ adapters: [adapted('part', by)], name: 'probe', summary: 'A probe.' });
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('adapter', () => {
    test('a chain lists the systems a machine is in, the most specific first, each once', () => {
        // Given - each machine's facts

        // When - each chain is derived
        const chains = [thisMac, ubuntu, debian, rocky, bare].map((facts) => chainOf(facts));

        // Then - the distribution, the ones it is like, its system, unix and any; never an empty word
        expect(chains).toStrictEqual([
            ['macos', 'unix', 'any'],
            ['ubuntu', 'debian', 'linux', 'unix', 'any'],
            ['debian', 'linux', 'unix', 'any'],
            ['rocky', 'rhel', 'centos', 'fedora', 'linux', 'unix', 'any'],
            ['linux', 'unix', 'any'],
        ]);
    });

    test('the most specific adapter wins, the role breaks a tie, and none is left where none is placed', () => {
        // Given - a part on linux and macos, one on unix with a debian layer, one shared by role, one on macos.host
        const meter = [on('linux'), on('macos')];
        const volume = [on('unix'), on('debian')];
        const share = [on('unix.host'), on('unix.guest'), on('unix')];
        const power = [on('macos.host')];

        // When - each part is resolved on each machine
        const machines = [thisMac, macGuest, ubuntu, debian, rocky, bare];
        const table = [meter, volume, share, power].map((by) =>
            machines.map((facts) => placed(by, facts)),
        );

        // Then - Ubuntu takes Debian's layer, being like Debian, and Rocky takes Linux's; the role wins on one system
        expect(table).toStrictEqual([
            ['macos', 'macos', 'linux', 'linux', 'linux', 'linux'],
            ['unix', 'unix', 'debian', 'debian', 'unix', 'unix'],
            ['unix.host', 'unix.guest', 'unix.guest', 'unix.guest', 'unix.guest', 'unix.guest'],
            ['macos.host', '-', '-', '-', '-', '-'],
        ]);
    });

    test('an extension applies where every part not optional resolves, and one that adapts nothing applies everywhere', () => {
        // Given - one with a required part on macos, one whose only part is optional, one that adapts nothing
        const jobs = { adapters: [adapted('jobs', [on('macos')])] };
        const optional = { adapters: [adapted('power', [on('macos.host')], { optional: true })] };

        // When - each is asked on a Mac and on Ubuntu
        const told = [jobs, optional, {}].map((one) => [
            applies(one, thisMac),
            applies(one, ubuntu),
        ]);

        // Then - the required part decides, the optional one never does
        expect(told).toStrictEqual([
            [true, false],
            [true, true],
            [true, true],
        ]);
    });

    test('a handler reaches the port of the machine it is called for, and none where its part does not resolve', () => {
        // Given - a part whose two adapters each make a port that says its system
        const meter = adapted<string>('meter', [
            on('linux', () => 'proc'),
            on('macos', () => 'sysctl'),
        ]);

        // When - its port is asked for a Mac, a Debian and a machine that says no system
        const ports = [thisMac, debian, { ...bare, system: '' }].map((facts) =>
            meter.of({ ...machineOf(), facts: () => facts }),
        );

        // Then - each resolves the same way the engine lists the page
        expect(ports).toStrictEqual(['sysctl', 'proc', undefined]);
    });

    test('an extension that places two adapters of one part alike, makes a port on some of them, or misspells a place, is refused', () => {
        // Given - three unsound parts, and a selector that is no selector

        // When - each is defined
        const told = [
            refusal([on('linux'), on('linux')]),
            refusal([on('linux', () => 1), on('macos')]),
            refusal([{ on: { system: 'Linux' } }]),
        ];
        let misspelt = '';
        try {
            on('macos.desk');
        } catch (error) {
            misspelt = error instanceof Error ? error.message : String(error);
        }

        // Then - each is refused naming the part and why
        expect(told).toStrictEqual([
            'defineExtension: the adapted part part has two adapters on linux',
            'defineExtension: the adapted part part makes its port on some adapters and not on others',
            'defineExtension: the adapted part part is placed on "Linux", which is no selector',
        ]);
        expect(misspelt).toContain('"macos.desk" is no selector');
    });
});
