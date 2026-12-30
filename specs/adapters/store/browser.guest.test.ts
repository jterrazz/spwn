import { installing } from '../../../packages/core/machine/plugin/__tests__/plugin/asked.ts';
import { leaving, opened, patience } from './__setup__/ubuntu.ts';
import type { Box } from './__setup__/ubuntu.ts';

// value: the profile parser of Ubuntu, told to read a profile and load nothing: a container shares the AppArmor of its
// host, which this proof leaves alone.
const parser = [
    'apt-get install -y -qq --no-install-recommends apparmor',
    'mv /usr/sbin/apparmor_parser /usr/sbin/apparmor_parser.real',
    String.raw`printf '#!/bin/sh\nexec /usr/sbin/apparmor_parser.real -Q -K "$@"\n' > /usr/sbin/apparmor_parser`,
    'chmod 755 /usr/sbin/apparmor_parser',
].join(' && ');

let held: Box | undefined;

describe('browser.guest', () => {
    afterAll(() => {
        held?.close();
    }, leaving);

    // invariant: Docker's own filter forbids the sandbox a browser makes for itself, so this container has none, and the
    // browser keeps its sandbox as on a machine.
    test(
        'the browser shared by jobs, installed from its real sources in a fresh Ubuntu, opens a page with its sandbox on, for a person and for agent-browser',
        async () => {
            // Given - an Ubuntu with no browser
            held = await opened('--security-opt', 'seccomp=unconfined');
            const box = held;
            const given = await box.rooted(parser);
            expect([given.exit, given.exit === 0 ? '' : given.errors]).toStrictEqual([0, '']);

            // When - the browser plugin is installed, with all it requires
            const [exit, , refused] = await box.dev.command(
                ...installing('@spwn/job-agent-browser'),
            );
            expect([refused, exit]).toStrictEqual(['', 0]);

            // Then - Chromium answers its name, and the job's own check opens a page in it
            const named = await box.typed('chromium --version');
            const checked = await box.typed('job-check browser-ready');
            expect(named.output).toMatch(
                /^(?:Chromium|Google Chrome for Testing|HeadlessShell) ?\d+\./u,
            );
            expect(checked.output).toBe('browser-ready: works\n');
        },
        patience * 2,
    );
});
