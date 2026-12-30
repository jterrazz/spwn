import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

type Skill = {
    readonly name: string;
    readonly path?: string;
    readonly ref?: string;
    readonly repo?: string;
    readonly summary?: string;
};

const folder = join(import.meta.dirname, '../../../machines/machinefiles');
const jobs = [
    [
        'reverse-engineer',
        'reverse-engineer-sample',
        {
            'compiler-ready': 'ok',
            'analysis-ready': 'ok',
            'formats-ready': 'ok',
            'rea-ready': 'ok',
            'providers-ready': 'ok',
            'rea-skill-ready': 'ok',
        },
    ],
    [
        'developer',
        'developer-sample',
        { 'github-auth': 'signed-in', 'compiler-ready': 'ok', 'docker-daemon': 'answers' },
    ],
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

type Named = {
    readonly packs?: readonly string[];
    readonly plugins?: readonly string[];
    readonly provides?: readonly string[];
    readonly requires?: readonly string[];
    readonly skills?: readonly Skill[];
};

function isNamed(value: unknown): value is Named {
    return typeof value === 'object' && value !== null;
}

function skills(name: string): readonly Skill[] {
    const value = Bun.YAML.parse(readFileSync(join(folder, '../plugins', `${name}.yaml`), 'utf8'));
    if (!isNamed(value) || value.skills === undefined) {
        throw new Error(name);
    }
    return value.skills;
}

// value: what a skill puts on a machine: its name and the exact files it is made of, whatever its sentence says.
function placed({ name, path, ref, repo }: Skill) {
    return { name, path, ref, repo };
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

// value: every program a plugin of the store provides, by the name it is typed.
const programs = new Set(
    readdirSync(join(folder, '../plugins'))
        .filter((file) => file.endsWith('.yaml'))
        .flatMap((file) => {
            const read = Bun.YAML.parse(readFileSync(join(folder, '../plugins', file), 'utf8'));
            return isNamed(read) ? (read.provides ?? []) : [];
        }),
);

// value: the programs a sentence names, each as a whole word; `Make a video` names none, `make` is typed in lower case.
function programsIn(sentence: string): readonly string[] {
    return (sentence.match(/[\w-]+/gu) ?? []).filter((word) => programs.has(word));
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
    test('the built-in jobs match the shelf exactly', () => {
        // Given - the Machinefiles available from a new copy of Spwn
        const files = readdirSync(folder)
            .filter((file) => file.endsWith('.yaml'))
            .toSorted();

        // Then - every one is included in the job proofs below
        expect(files).toStrictEqual(jobs.map(([name]) => `${name}.yaml`).toSorted());
    });

    test('the reverse engineer installs the official REA release and its local tools', () => {
        // Given - the workspace, its runtime plugin and the archive the installer checks
        const plugins = join(folder, '../plugins');
        const workspace = readFileSync(join(plugins, 'reverse-engineer-sample.yaml'), 'utf8');
        const runtime = readFileSync(join(plugins, 'job-rea.yaml'), 'utf8');
        const script = readFileSync(join(plugins, 'job-rea/scripts/install.sh'), 'utf8');

        // Then - one version supplies the program, with no package scripts or agent setup on the host
        expect(workspace).toContain("'@spwn/job-rea'");
        expect(runtime).toContain("'@spwn/job-node'");
        expect(script).toMatch(/rea-agents-7\.2\.0\.tgz [a-f0-9]{128} /u);
        expect(script).not.toMatch(/npm install|npx |rea setup/u);
    });

    test('matches the official source to the agent skill', () => {
        // Given - the source archive installed in the guest
        const launcher = readFileSync(
            join(folder, '../plugins/job-rea/scripts/install.sh'),
            'utf8',
        );
        const revision = 'b945c9c83362fc49e12082378d09f77b2a386544';

        // Then - the skill and the offline source use the release commit
        expect(skills('reverse-engineer-sample').map(placed)).toContainEqual({
            name: 'reverse-engineer-anything',
            path: '.agents/skills/reverse-engineer-anything',
            ref: revision,
            repo: 'morluto/rea',
        });
        expect(launcher).toContain(`https://codeload.github.com/morluto/rea/tar.gz/${revision}`);
    });

    test('gives REA a second static reader with its checked Linux ARM64 release', () => {
        // Given - the machine prepares two ways to inspect a local library
        const plugins = join(folder, '../plugins');
        const launcher = readFileSync(join(plugins, 'job-rea/scripts/install.sh'), 'utf8');

        // Then - Kuna is local to this job and available to the REA command
        expect(launcher).toMatch(/kuna-v1\.1000-linux-arm64\.tar\.gz [a-f0-9]{128} /u);
        expect(launcher).toContain('REA_KUNA_COMMAND');
        expect(launcher).toContain('tools/kuna/NOTICE');
    });

    test('pins the other providers to the installed REA', () => {
        // Given - the two installers for Linux on Apple silicon
        const plugins = join(folder, '../plugins');
        const launcher = readFileSync(join(plugins, 'job-rea/scripts/install.sh'), 'utf8');
        const native = readFileSync(join(plugins, 'job-ghidra/scripts/install.sh'), 'utf8');

        // Then - each provider has a checked input and the reader targets ARM64
        expect(launcher).toMatch(/jadx-headless-mcp-0\.8\.0-all\.jar [a-f0-9]{128} /u);
        expect(launcher).toMatch(/wabt-1\.0\.42-linux-arm64\.tar\.gz [a-f0-9]{128} /u);
        expect(launcher).toMatch(/apktool_3\.0\.3\.jar [a-f0-9]{128} /u);
        expect(native).toMatch(/ghidra_12\.2_PUBLIC_20261016\.zip [a-f0-9]{128} /u);
        expect(native).toContain('linux_arm_64/decompile');
    });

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
        const said = every
            .filter((one) => shows.includes(one.name))
            .map((one) => one.summary ?? '');

        // Then - none is without a sentence or tells an agent when to use it, and those shown name no program
        expect(
            every.filter((one) => !/^(?!Use (?:when|this)\b)[A-Z].+\.$/u.test(one.summary ?? '')),
        ).toStrictEqual([]);
        expect([3, 4, 5]).toContain(shows.length);
        expect(said).toHaveLength(shows.length);
        expect(said.filter((one) => !/^[^`_.{}<>]{10,79}\.$/u.test(one))).toStrictEqual([]);
        expect(said.flatMap(programsIn)).toStrictEqual([]);
    });

    test('a sentence that names a program is seen, and one that only uses its word as a verb is not', () => {
        // Given - a sentence of each kind
        const named = 'Drive agent-browser, the browser automation command.';
        const plain = 'Make a video from pictures, clips, text and charts.';

        // Then - the program is said by name
        expect([programsIn(named), programsIn(plain)]).toStrictEqual([['agent-browser'], []]);
    });

    // invariant: a person reads the same sentence for the same skill in every job.
    test('a skill that several jobs install is said in one sentence', () => {
        // Given - each skill of each job, with its sentence
        const every = jobs.flatMap(([name]) => installedBy(`machinefiles/${name}`));
        const said = new Set(every.map((one) => `${one.name}: ${one.summary ?? ''}`));

        // Then - no skill has two
        expect(said.size).toBe(new Set(every.map((one) => one.name)).size);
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
        ['notebook-sample', ['analyst-skills', 'office-skills']],
        ['video-sample', ['hyperframes', 'remotion-skills']],
        ['job-agent-browser', ['agent-browser']],
    ] as const)('%s keeps the full skill set and revisions', (sample, originals) => {
        // Given - the skills from the store plugins with general installers
        const expected = originals.flatMap(skills).map(placed);

        // Then - using the verified job installers preserves every skill
        expect(skills(sample).map(placed)).toStrictEqual(expected);
    });
});
