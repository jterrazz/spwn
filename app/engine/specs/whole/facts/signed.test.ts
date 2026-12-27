import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { soon, told, unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { machine } from './__setup__/machine.ts';
import { signing } from './__setup__/signing.ts';

afterAll(async () => {
    await unmade();
});

// value: a guest whose `gh` signs in at once, by its code, and keeps that in a file, over the shell of this computer.
const gh = `in="$(dirname "$0")/signed"
case "$1 $2" in
'auth status') [ -e "$in" ] && echo '✓ Logged in to github.com account ada' || { echo 'You are not logged into any GitHub hosts. To log in, run: gh auth login' >&2; exit 1; } ;;
'auth login') echo 'one-time code: ABCD-1234'; echo 'https://github.com/login/device'; sleep 0.2; : > "$in" ;;
'auth logout') rm "$in" ;;
'api user') [ -e "$in" ] && echo ada || exit 4 ;;
esac
`;

describe('signed', () => {
    // invariant: whoever reads the needs or the checks after a sign-in or a sign-out is told what is, and the machine ran
    // for it nothing but what says who is signed in.
    test('a sign-in takes its need away as it answers, a sign-out brings it back, and the journal says both by service alone', async () => {
        // Given - a machine whose file expects GitHub signed in, and the need that says it is not
        const { left, place, runs } = await machine(signing(gh));
        const file = join(place.home, 'dev.yaml');
        writeFileSync(file, 'plugins:\n  - "@spwn/gh"\nchecks:\n  github-auth: signed-in\n', {
            mode: 0o600,
        });
        const env = { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' };
        // invariant: following the file makes the disk check stale. A list can hand back its last answer
        // while the check runs. Count the setup read from the follow, before measuring the sign-in alone.
        const start = readFileSync(runs, 'utf8').length;
        const followed = told(place.home, ['machinefile', 'follow', file, '--on', 'dev'], env);
        const needs = async (): Promise<boolean> => {
            const listed = await call(place, '{"call":"needs.list","input":{}}');
            return listed.includes('github-auth');
        };
        const before = await needs();
        const diskRead = await soon(() =>
            readFileSync(runs, 'utf8').slice(start).includes(' df -Pk /\n'),
        );

        // When - it is signed in, then out
        const lines = readFileSync(runs, 'utf8').split('\n').length;
        const on = '"input":{"machine":"dev","service":"gh"';
        const signedIn = await call(place, `{"call":"accounts.sign-in",${on}}}`);
        const during = readFileSync(runs, 'utf8')
            .split('\n')
            .slice(lines - 1);
        const after = await needs();
        const checks = await call(place, '{"call":"checks.list","input":{}}');
        const signedOut = told(
            place.home,
            ['accounts', 'sign-out', 'gh', '--on', 'dev', '--yes'],
            env,
        );
        const back = await needs();
        const kept = await call(place, '{"call":"journal.show","input":{}}');

        // When - it is signed in by hand, and its page looks at its file
        writeFileSync(join(place.machines, 'programs', 'signed'), '');
        await call(place, '{"call":"machinefile.list","input":{"machine":"dev"}}');
        const looked = await soon(async () => !(await needs()));

        // Then - each answer is already what is true
        expect([
            followed.exit,
            diskRead,
            signedIn.includes('"provider":"gh"'),
            signedOut.exit,
        ]).toStrictEqual([0, true, true, 0]);
        expect([before, after, checks.includes('needs a look'), back, looked]).toStrictEqual([
            true,
            false,
            false,
            true,
            true,
        ]);
        expect(kept).toMatch(/"accounts\.sign-in"[^}]*"output":"sign-in to GitHub"/u);
        expect(kept).toMatch(/"accounts\.sign-out"[^}]*"output":"sign-out of GitHub"/u);
        const beside = during.filter((line) => / df | defaults | dpkg/u.test(line));
        expect([/ada|ABCD/u.test(kept), beside]).toStrictEqual([false, []]);
        await left();
    }, 60_000);
});
