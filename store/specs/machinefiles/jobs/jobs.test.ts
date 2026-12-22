import { existsSync, readFileSync } from 'node:fs';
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

type Skill = { readonly name: string; readonly summary?: string };
type Named = {
    readonly packs?: readonly string[];
    readonly plugins?: readonly string[];
    readonly requires?: readonly string[];
    readonly skills?: readonly Skill[];
};

function isNamed(value: unknown): value is Named {
    return typeof value === 'object' && value !== null;
}

function base(name: string): string {
    return name.replace('@spwn/', '');
}

// value: every skill a file of the store puts on a machine, through its packs and what each plugin requires.
function installedBy(path: string, seen = new Set<string>()): readonly Skill[] {
    const at = [`${path}.yaml`, `${path}/plugin.yaml`].find((one) =>
        existsSync(join(folder, '..', one)),
    );
    if (at === undefined || seen.has(at)) {
        return [];
    }
    seen.add(at);
    const read = Bun.YAML.parse(readFileSync(join(folder, '..', at), 'utf8'));
    if (!isNamed(read)) {
        throw new Error(at);
    }
    return [
        ...(read.packs ?? []).flatMap((name) => installedBy(`packs/${base(name)}`, seen)),
        ...[...(read.plugins ?? []), ...(read.requires ?? [])].flatMap((name) =>
            installedBy(`plugins/${base(name)}`, seen),
        ),
        ...(read.skills ?? []),
    ];
}

type Start = { readonly sample: string; readonly waits: readonly string[] };
type Card = {
    readonly icon: string;
    readonly skills: readonly string[];
    readonly start: Start;
    readonly title: string;
};

function isCard(value: unknown): value is Card {
    return typeof value === 'object' && value !== null && 'title' in value && 'icon' in value;
}

function cardOf(name: string): Card {
    const card = Bun.YAML.parse(readFileSync(join(folder, name, 'job.yaml'), 'utf8'));
    if (!isCard(card)) {
        throw new Error(name);
    }
    return card;
}

describe('jobs', () => {
    test('no two jobs of the shelf share a name or an icon', () => {
        // Given - the card of each job that ships
        const cards = jobs.map(([name]) => cardOf(name));

        // Then - each job is told apart by both
        expect(new Set(cards.map((card) => card.title)).size).toBe(jobs.length);
        expect(new Set(cards.map((card) => card.icon)).size).toBe(jobs.length);
    });

    test.each(jobs)('%s waits for Claude alone and says what its sample does', (name) => {
        // Given - the card of the job
        const { start } = cardOf(name);

        // Then - the sample is one sentence
        expect(start.waits).toStrictEqual(['claude']);
        expect(start.sample).toMatch(/^[A-Z][^.]+\.$/u);
    });

    // invariant: a person reads what a job can do in the words of the plugins it installs, so each skill of a job has a
    // sentence, and the ones its card shows are written for them, never for an agent.
    test.each(jobs)('%s shows three to five skills it installs, each in plain words', (name) => {
        // Given - every skill the job installs, and the ones its card shows
        const { skills: shows } = cardOf(name);
        const every = installedBy(`machinefiles/${name}`);
        const said = every.filter((one) => shows.includes(one.name)).map((one) => one.summary);

        // Then - none is without a sentence or tells an agent when to use it, and those shown name no command
        expect(
            every.filter((one) => !/^(?!Use (?:when|this)\b)[A-Z].+\.$/u.test(one.summary ?? '')),
        ).toStrictEqual([]);
        expect(shows.length).toBeGreaterThanOrEqual(3);
        expect(shows.length).toBeLessThanOrEqual(5);
        expect(said).toHaveLength(shows.length);
        expect(said.filter((one) => !/^[^`_.{}<>]{10,79}\.$/u.test(one ?? ''))).toStrictEqual([]);
    });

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
