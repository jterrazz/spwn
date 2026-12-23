import type { Fleet } from '../../../application/fleet/gateway.ts';
import { sealed } from '../engine/deadline.ts';
import { engineFleet } from '../engine/fleet/fleet.ts';
import refusals from '../engine/fleet/refusals.generated.json' with { type: 'json' };
import type { Timer, Transport } from '../engine/watched.ts';
import { CAUSED } from './caused.ts';
import { FILES } from './files.ts';
import { RULES } from './history.ts';
import { JOBS } from './jobs.ts';
import { IDLE, plannedOf } from './plans.ts';
import { FIXED_NOW } from './state.ts';

const PLUGINS =
    'actionlint age agent-browser agent-desktop analyst-skills ansible-lint ansible ast-grep authorized-key automatic-updates bat bitwarden bookkeeper-skills browser-use build-essential bun ccusage claude-code claude-desktop clock-synced cocoapods compressor coreutils developer-skills dia difftastic discord disk-used dock docker duckdb eza fd ffmpeg filevault final-cut-pro firewall font-jetbrains-mono fonts gatekeeper gh ghostty git-filter-repo git-identity git-signing git github-mcp google-chrome gotestsum gpg hcloud helm helmfile herdr-app homebrew hushlogin hyperfine hyperframes-chrome hyperframes-quiet hyperframes infisical jq jump-desktop-connect jump-desktop jupyterlab k3d kubeconform kubectl libreoffice logic-pro mas mise never-sleeps node notion office-skills ohmyzsh passepartout pending-updates pipifier playwright-mcp poppler postgresql-client qmd qrencode raindrop rclone remote-login remotion-skills restart-after-power-cut ripgrep rtk rustup screen-lock sevenzip shellcheck sip ssh-key starship support-skills system terraform tesseract time-machine tmux uv watchman x xcodegen yt-dlp zed zoxide zsh zstd'.split(
        ' ',
    );
const IMAGES = ['macos-xcode', 'macos', 'ubuntu-24.04'];
const EXTENSIONS = [
    ['accounts', 'Accounts', 'key', 'Sign a machine in to the services its tools need.'],
    ['activity', 'Activity', 'pulse', 'See how hard a machine works, now and over the last hours.'],
    ['awake', 'Awake', 'sun', 'Keep a machine from sleeping while work runs on it.'],
    ['automations', 'Automations', 'layers', 'See what a machine runs with no window.'],
    ['ports', 'Ports', 'arrows', 'See what listens on a machine and who can reach it.'],
    [
        'servers',
        'Servers',
        'server',
        'Mark a machine as a server, and check that it answers each time its servers are listed.',
    ],
    ['storage', 'Storage', 'database', 'See what a machine keeps and free what it can rebuild.'],
];

const group = (kind: string, names: readonly string[]) => ({
    kind,
    files: names.map((name) => ({
        name: `@spwn/${name}`,
        summary:
            kind === 'plugin' ? `Install ${name} on a machine.` : `A system image for ${name}.`,
    })),
});
const templates = [
    'agent-workspace',
    'analytics',
    'automation',
    'build',
    'data',
    'design',
    'docs',
    'frontend',
    'graphics',
    'ios',
    'media',
    'python',
    'swift',
    'web',
];
function catalogue() {
    return {
        sources: [
            {
                source: 'spwn',
                kinds: [
                    group('image', IMAGES),
                    group('plugin', PLUGINS),
                    {
                        kind: 'pack',
                        files: [
                            {
                                name: '@spwn/agent-base',
                                summary: 'Command line tools for an agent.',
                            },
                            {
                                name: '@spwn/agent-ready',
                                summary: 'Tools and skills for an agent.',
                            },
                        ],
                    },
                    {
                        kind: 'template',
                        files: templates.map((name) => ({
                            name: `@spwn/${name}`,
                            summary: `A Linux workspace for ${name}.`,
                        })),
                    },
                ],
            },
            {
                source: 'project',
                kinds: [
                    {
                        kind: 'machinefile',
                        files: FILES.map((one) => ({ name: one.id, summary: one.d })),
                    },
                ],
            },
        ],
    };
}

const HARDWARE = {
    chip: 'Apple M4 Pro',
    cores: 14,
    memoryBytes: 64 * 1024 ** 3,
    uptimeSeconds: 9000,
};

function activity(at: number, span: unknown, legacy: boolean) {
    const capacity = legacy ? {} : { cores: HARDWARE.cores };
    const disk = { total: 893 * 1024 ** 3, used: 501 * 1024 ** 3 };
    const samples = Array.from(
        { length: span === '6m' ? 6 : span === '24h' ? 1440 : 60 },
        (_, i) => ({
            at: new Date(at - i * 60_000).toISOString(),
            ...capacity,
            busy: i === 2 ? 243 : Math.round(75 + 38 * Math.cos(i / 4) + 23 * Math.sin(i * 3)),
            disk,
            memory: {
                total: HARDWARE.memoryBytes,
                used: Math.round((46 + 3 * Math.sin(i / 3) + 2 * Math.cos(i)) * 1024 ** 3),
            },
        }),
    ).toReversed();
    return {
        machine: 'This Mac',
        span,
        samples,
        ...capacity,
        now: samples.at(-1)?.busy,
        memory: samples.at(-1)?.memory,
        disk,
        rates: [],
    };
}

function calls(at: number) {
    return [
        'machines.create',
        'machines.create',
        'engine.quit',
        'machines.delete',
        'machines.stop',
        'machines.create',
        'machines.delete',
        'machines.create',
        'engine.quit',
    ].map((call, i) => ({
        call,
        at: new Date(at - (i < 3 ? 1 : i < 8 ? 2 : 4) * 86_400_000 - i * 360_000).toISOString(),
        actor: 'you',
        ...(i === 0
            ? {
                  target: 'Dev',
                  sentence:
                      'the Machinefile a machine is made from cannot be read, or holds what a machine could not follow, so nothing is made',
              }
            : {}),
        took: i === 2 ? 0 : 2600,
        ...(i < 2 ? { outcome: 'refused', failure: refusals.badMachinefile } : { outcome: 'done' }),
    }));
}

function extensions(machine: string) {
    return {
        'engine.status': { pid: 7 },
        'engine.judge': { compatible: true },
        'accounts.list': {
            machine,
            signins: [
                { provider: 'gh', label: 'GitHub', state: 'signed-in', who: 'alex' },
                { provider: 'npm', label: 'npm', state: 'signed-out', who: '' },
            ],
        },
        'awake.show': { battery: false, 'on-battery': false, percent: 0 },
        'automations.list': {
            machine,
            automations: JOBS,
            folded: [],
        },
        'servers.list': { servers: [] },
        'storage.show': {
            used: 501 * 1024,
            free: 392 * 1024,
            rebuilt: [
                { goes: 'derived data', plugin: 'xcode', size: 3100 },
                { goes: 'npm cache', plugin: 'npm', size: 1400 },
                { goes: 'the whole .cache', plugin: 'every program', size: 2300 },
            ],
            unread: [],
        },
        'ports.list': {
            shares: [{ link: 'https://mac-mini.example.ts.net', port: 3000, to: 'private' }],
            listening: [
                ...Array.from({ length: 30 }, (_, i) => ({ port: 4336 + i, reach: 'local' })),
                ...[5000, 7000].map((port) => ({
                    port,
                    program: 'AirPlay (ControlCenter)',
                    reach: 'needs-you',
                })),
                { port: 50_936, reach: 'needs-you' },
            ],
        },
        'permissions.list': {
            permissions: ['Local Network', 'Open at login', 'Notifications', 'Touch ID'].map(
                (name) => ({
                    name,
                    required: false,
                    state: 'unread',
                    reason: 'Access on this device.',
                }),
            ),
        },
        'hypervisor.show': { name: 'Tart', trust: 'trusted' },
    };
}

function answers(at: number, legacy: boolean): Readonly<Record<string, unknown>> {
    const machine = 'This Mac';
    return {
        'machines.watch': {
            machines: [
                {
                    id: machine,
                    name: machine,
                    kind: 'this-mac',
                    state: 'running',
                    title: 'Mac Mini',
                },
            ],
        },
        'devices.list': { devices: [], linked: [] },
        'devices.show': {
            this: true,
            name: machine,
            channels: ['machines'],
            fingerprint: 'example',
            paired: '',
            ...(legacy ? {} : HARDWARE),
        },
        ...IDLE,
        'extensions.list': {
            extensions: EXTENSIONS.map(([name, title, icon, summary]) => ({
                name,
                summary,
                pages: [{ title, icon }],
            })),
        },
        'checks.list': {
            at: new Date(at).toISOString(),
            machines: [{ machine, device: machine, machinefile: '', rows: [], observed: {} }],
        },
        'journal.show': { lines: calls(at) },
        'library.list': catalogue(),
        'images.list': {
            images: IMAGES.map((name) => ({
                name,
                system: name.startsWith('mac') ? 'macos' : 'linux',
                state: name.startsWith('mac') ? 'absent' : 'here',
            })),
        },
        'rules.list': {
            upkeep: '03:00',
            rules: RULES.map((rule, i) => ({
                id: String(i),
                sentence: rule.s,
                kind: rule.k === 'Reports' ? 'reports' : rule.k === 'Blocks' ? 'blocks' : 'acts',
                on: false,
            })),
        },
        'upkeep.show': { at: '03:00' },
        ...extensions(machine),
    };
}

// invariant: the installed window's readers see only synthetic documents. No transport reaches a process.
export function realFleet(
    timer: Timer,
    {
        legacy = false,
        wrap,
    }: { readonly legacy?: boolean; readonly wrap?: (transport: Transport) => Transport } = {},
): Fleet {
    const now = () => timer.now?.().getTime() ?? FIXED_NOW;
    const docs = { ...answers(now(), legacy), ...(legacy ? {} : CAUSED) };
    const transport: Transport = (call, input, heard, word) => {
        const answer =
            plannedOf(call, input, word) ??
            (call === 'activity.show' ? activity(now(), input.span, legacy) : docs[call]);
        if (answer !== undefined) {
            heard({ kind: 'line', line: JSON.stringify({ answer }) });
        } else if (!call.endsWith('.watch')) {
            heard({ kind: 'lost', said: 'Unavailable in this preview.' });
        }
        return () => undefined;
    };
    const fleet = engineFleet({ timer, transport: sealed(wrap?.(transport) ?? transport) });
    return {
        ...fleet,
        run: async () => ({ kind: 'refused', said: 'This preview is read-only.' }),
    };
}
