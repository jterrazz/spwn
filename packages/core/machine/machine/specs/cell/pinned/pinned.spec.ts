import { pinnedByTheRealPrograms } from '../../../__tests__/environment/pinned.ts';
import { integration } from '../cell.specification.ts';

describe('pinned', () => {
    test('the real ssh, sshd, ssh-keygen and sh read what the own host hands them as it means: the pin alone lets a login in', async () => {
        // Given - Spwn's own configuration and known hosts for `build`, whose way there is a real sshd of the cell
        const result = await integration.call(
            async ({ cell }) => await pinnedByTheRealPrograms(cell),
        );

        // Then - held strictly to Spwn's pin; let in by the key pinned alone; a name with no block closed; one word
        expect(result.value).toStrictEqual({
            dials: [
                '255 host key taken, login refused',
                '255 host key refused',
                '255 host key refused',
                '255 for a name with no block',
            ],
            keyed: { hostile: true, line: true, mode: '600', touched: [] },
            options: {
                checkhostip: 'no',
                forwardagent: 'no',
                globalknownhostsfile: 'none',
                hostkeyalgorithms: 'ssh-ed25519',
                hostkeyalias: 'build',
                identitiesonly: 'yes',
                identityagent: '<chain>/agent.sock',
                identityfile: '<chain>%/device.pub',
                kbdinteractiveauthentication: 'no',
                passwordauthentication: 'no',
                proxycommand: '"<chain>%/spwn" internal pipe %h',
                stricthostkeychecking: 'true',
                updatehostkeys: 'false',
                user: 'admin',
                userknownhostsfile: '<chain>/known_hosts',
            },
            print: true,
            stranger: {
                globalknownhostsfile: 'none',
                identitiesonly: 'yes',
                identityagent: 'none',
                kbdinteractiveauthentication: 'no',
                passwordauthentication: 'no',
                proxycommand: '/usr/bin/false',
                stricthostkeychecking: 'true',
                userknownhostsfile: '/dev/null',
            },
        });
    });
});
