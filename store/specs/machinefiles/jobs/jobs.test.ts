import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = join(import.meta.dirname, '../../../machinefiles');
const jobs = [
    [
        'developer',
        'developer-sample',
        { 'github-auth': 'signed-in', 'compiler-ready': 'ok', 'docker-daemon': 'answers' },
    ],
    ['customer-support', 'support-sample', { 'browser-ready': 'ok', 'clock-synced': 'on' }],
    [
        'bookkeeper',
        'bookkeeper-sample',
        { 'spreadsheet-ready': 'ok', 'ocr-ready': 'ok', 'browser-ready': 'ok' },
    ],
    ['data-analyst', 'notebook-sample', { 'duckdb-answers': 'ok', 'jupyter-kernel': 'python3' }],
    [
        'video-editor',
        'video-sample',
        {
            'encoder-ready': 'ok',
            'fonts-ready': 'ok',
            'hyperframes-doctor': 'ok',
            'hyperframes-telemetry': 'off',
        },
    ],
] as const;

function skills(name: string): unknown[] {
    const path = join(folder, '../plugins', `${name}.yaml`);
    const value = Bun.YAML.parse(readFileSync(path, 'utf8'));
    if (
        typeof value !== 'object' ||
        value === null ||
        !('skills' in value) ||
        !Array.isArray(value.skills)
    ) {
        throw new Error(name);
    }
    return value.skills;
}

describe('jobs', () => {
    test.each(jobs)(
        '%s names its tools and checks without requesting a login',
        (name, trade, expected) => {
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
                packs: ['@spwn/job-base'],
                checks: {
                    'disk-used': 'under-80',
                    'claude-auth': 'signed-in',
                    ...expected,
                },
            });
            expect(file).not.toMatch(/^(?:accounts|signins|vm):/mu);
        },
    );

    test.each([
        ['developer-sample', ['developer-skills']],
        ['bookkeeper-sample', ['bookkeeper-skills', 'office-skills']],
        ['support-sample', ['support-skills']],
        ['notebook-sample', ['analyst-skills', 'office-skills']],
        ['video-sample', ['hyperframes', 'remotion-skills']],
        ['job-agent-browser', ['agent-browser']],
    ] as const)('%s keeps the full skill set and revisions', (sample, originals) => {
        // Given - the skills from the store plugins with general installers
        const expected = originals.flatMap(skills);

        // Then - using the verified job installers preserves every skill
        expect(skills(sample)).toStrictEqual(expected);
    });
});
