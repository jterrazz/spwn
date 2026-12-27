import { judge } from '../../../internal/application/check.ts';

const signedOut = 'You are not logged into any GitHub hosts. To log in, run: gh auth login\n';
const signedIn = 'github.com\n  ✓ Logged in to github.com account octocat (keyring)\n';

describe('github', () => {
    test.each([
        ['', signedOut, 1, 'signed-out'],
        [signedIn, '', 0, 'signed-in'],
        [signedIn, 'connection failed', 1, undefined],
        [signedOut, '', 0, undefined],
        ['', signedOut, 127, undefined],
        ['', 'not logged in: network error', 1, undefined],
    ] as const)('reads gh stdout %j, stderr %j and exit %i', (output, errors, exit, have) => {
        // Given - the declared sign-in check and separate streams from gh
        const check = {
            name: 'github-auth',
            summary: 'GitHub sign-in.',
            read: ['gh', 'auth', 'status'],
            values: { 'signed-in': 'Logged in to', 'signed-out': 'not logged in' },
            fix: 'Run gh auth login.',
        };
        const answer = { output, errors, exit };

        // Then - only the expected diagnostic offers a repair and account details stay private
        const row = judge(check, 'signed-in', [answer], new Date(0));
        expect(row.have).toBe(have);
        expect(row.fix).toBe(have === 'signed-out' ? check.fix : undefined);
        expect(JSON.stringify(row)).not.toContain('octocat');
        expect(
            judge(
                { ...check, name: 'other' },
                'signed-in',
                [{ ...answer, output: '' }],
                new Date(0),
            ).have,
        ).toBeUndefined();
    });
});
