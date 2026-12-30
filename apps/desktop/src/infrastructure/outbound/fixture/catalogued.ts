import { FILES } from './files.ts';

const PLUGINS =
    'actionlint age agent-browser agent-desktop analyst-skills ansible-lint ansible ast-grep authorized-key automatic-updates bat bitwarden bookkeeper-skills browser-use build-essential bun ccusage claude-code claude-desktop clock-synced cocoapods compressor coreutils developer-skills dia difftastic discord disk-used dock docker duckdb eza fd ffmpeg filevault final-cut-pro firewall font-jetbrains-mono fonts gatekeeper gh ghostty git-filter-repo git-identity git-signing git github-mcp google-chrome gotestsum gpg hcloud helm helmfile herdr-app homebrew hushlogin hyperfine hyperframes-chrome hyperframes-quiet hyperframes infisical job-formats job-ghidra job-rea jq jump-desktop-connect jump-desktop jupyterlab k3d kubeconform kubectl libreoffice logic-pro mas mise never-sleeps node notion office-skills ohmyzsh passepartout pending-updates pipifier playwright-mcp poppler postgresql-client qmd qrencode raindrop rclone remote-login remotion-skills restart-after-power-cut reverse-engineer-sample ripgrep rtk rustup screen-lock sevenzip shellcheck sip ssh-key starship system terraform tesseract time-machine tmux uv watchman x xcodegen yt-dlp zed zoxide zsh zstd'.split(
        ' ',
    );
export const IMAGES = ['macos-xcode', 'macos', 'ubuntu-24.04'];

// value: a Machinefile of the owner's own project, which says no title and no icon.
export const PROJECT_FILE = 'machines/ios-build.yaml';

// value: the Machinefiles Spwn ships, as the store of this tree names and draws them.
const SHIPPED = [
    [
        'developer',
        'Developer',
        'code',
        'Write code, run its tests and review changes before they ship.',
    ],
    [
        'bookkeeper',
        'Bookkeeper',
        'calc',
        'Match receipts to bank statements and list what does not add up.',
    ],
    [
        'reverse-engineer',
        'Reverse engineer',
        'search',
        'Compare builds with REA and explain how a feature changed.',
    ],
    [
        'video-editor',
        'Video editor',
        'film',
        'Turn pictures and clips into short videos with captions.',
    ],
    [
        'data-analyst',
        'Data analyst',
        'chart',
        'Explore your data, answer questions and draw charts you can share.',
    ],
] as const;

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
// value: the Library of an installed engine: what Spwn ships, and the files of a project.
export function catalogue() {
    return {
        sources: [
            {
                source: 'spwn',
                kinds: [
                    {
                        kind: 'machinefile',
                        files: SHIPPED.map(([name, title, icon, summary]) => ({
                            name: `@spwn/${name}`,
                            icon,
                            summary,
                            system: 'linux',
                            title,
                        })),
                    },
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
                        files: [
                            ...FILES.map((one) => ({ name: one.id, summary: one.d })),
                            { name: PROJECT_FILE, summary: 'Build and test an iPhone app.' },
                        ],
                    },
                ],
            },
        ],
    };
}
