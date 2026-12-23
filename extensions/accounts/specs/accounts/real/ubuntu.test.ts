import { background, newMachine } from '@spwn/core/engine/extensiontest';
import { accounts } from '@spwn/extensions/accounts';

import { list } from '../../../internal/application/signins.ts';

// value: what a real Ubuntu 24.04.5 answered on 2026-12-23 with nobody signed in: gh 2.45.0 and npm 9.2.0 of its
// archive, whose errors open with `npm ERR!`, where a later npm writes `npm error`.
const answers: Readonly<Record<string, { errors: string; exit: number; output: string }>> = {
    'gh api user --jq .login': {
        errors: 'To get started with GitHub CLI, please run:  gh auth login\nAlternatively, populate the GH_TOKEN environment variable with a GitHub API authentication token.\n',
        exit: 4,
        output: '',
    },
    'npm whoami --logs-max=0': {
        errors: 'npm ERR! code ENEEDAUTH\nnpm ERR! need auth This command requires you to be logged in.\nnpm ERR! need auth You need to authorize this machine using `npm adduser`\n\nnpm ERR! Log files were not written due to the config logs-max=0\n',
        exit: 1,
        output: '',
    },
};

describe('ubuntu', () => {
    test('a real Ubuntu where nobody signed in reads as signed out of both providers', async () => {
        // Given - a machine that answers as the real one did
        const machine = Object.assign(newMachine('dev', accounts()), {
            run: async (_context: unknown, ...command: readonly string[]) =>
                await Promise.resolve(
                    answers[command.join(' ')] ?? { errors: '', exit: 127, output: '' },
                ),
        });

        // When - its sign-ins are listed
        const { signins } = await list(background(), machine, { service: null });

        // Then - each is out, and none is unread
        expect(signins.map((one) => [one.provider, one.state])).toStrictEqual([
            ['gh', 'signed-out'],
            ['npm', 'signed-out'],
        ]);
    });
});
