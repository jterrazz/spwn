import { settled } from '@spwn/test/double';

import { inWorld, planOf } from '../__setup__/store.ts';

function doesOf(answered: string): readonly string[] {
    return [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map((one) => one.groups?.does ?? '');
}

describe('sudo', () => {
    afterEach(settled);

    // invariant: a cask shipped as an installer package has Homebrew run sudo itself, an admin command the plan neither
    // names nor authorizes once: on This Mac it is refused by its name and sentence before anything runs, and in a
    // machine of the fleet it is planned as any cask (RECONCILED U13, R2; no way on a host is proved in this lot).
    test.each([
        [
            'This Mac',
            false,
            'plugins.climbs-on-host: @fleet/vpn: the cask "vpn-installer" is shipped as an installer package, which Homebrew installs by reaching root itself, an admin command the plan neither names nor authorizes once: on This Mac it is refused until a way is proved, and it installs in a machine of the fleet',
        ],
        ['a machine of the fleet', true, 'install the cask vpn-installer (2.0) for @fleet/vpn'],
    ] as const)('a cask shipped as an installer package, on %s', async (_does, guest, told) => {
        // Given - a Mac of the world whose Homebrew holds nothing, and a cask shipped as an installer package
        const mac = inWorld('macos', {
            beside: new Map([
                [
                    '@fleet/vpn',
                    "kind: plugin\nsummary: 'A VPN.'\napp:\n    install:\n        cask: vpn-installer\n",
                ],
            ]),
            store: false,
        });
        if (guest) {
            mac.hosted();
        }

        // When - the cask is planned
        const [, plan, refused] = await planOf(mac, '@fleet/vpn');

        // Then - refused by its sentence on This Mac; one step of Homebrew in a machine of the fleet
        expect(guest ? doesOf(plan) : [refused.trim()]).toStrictEqual([told]);
    });
});
