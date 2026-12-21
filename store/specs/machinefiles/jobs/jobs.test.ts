import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = join(import.meta.dirname, '../../../machinefiles');
const jobs = [
    ['developer', 'developer-skills', 'github-auth', 'compiler-ready'],
    ['customer-support', 'support-skills', 'browser-ready', 'clock-synced'],
    ['bookkeeper', 'bookkeeper-skills', 'spreadsheet-ready', 'ocr-ready'],
    ['data-analyst', 'analyst-skills', 'duckdb-answers', 'jupyter-kernel'],
    [
        'video-editor',
        'hyperframes',
        'hyperframes-doctor',
        'hyperframes-telemetry',
        'hyperframes-renders',
    ],
] as const;

describe('jobs', () => {
    test.each(jobs)(
        '%s names its tools and checks without requesting a login',
        (name, trade, ...expected) => {
            // Given - the Machinefile and the account names the person needs to connect
            const file = readFileSync(join(folder, `${name}.yaml`), 'utf8');
            const card = readFileSync(join(folder, name, 'job.yaml'), 'utf8');

            // Then - every expected check is live and no account action is part of the install
            expect(Bun.YAML.parse(card)).toMatchObject({
                accounts: { claude: 'vault:claude-token' },
                proof: 'preview',
                system: 'linux',
            });
            expect(file).toContain(`'@spwn/${trade}'`);
            expect(Bun.YAML.parse(file)).toMatchObject({
                kind: 'machinefile',
                image: '@spwn/ubuntu-24.04',
                packs: ['@spwn/agent-base'],
                checks: {
                    'disk-used': 'under-80',
                    'claude-auth': 'signed-in',
                    ...Object.fromEntries(expected.map((check) => [check, expect.any(String)])),
                },
            });
            expect(file).not.toMatch(/^(?:accounts|signins|vm):/mu);
        },
    );
});
