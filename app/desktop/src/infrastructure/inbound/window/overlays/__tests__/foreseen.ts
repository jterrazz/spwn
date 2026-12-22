const file = '@spwn/developer';
export const seenDigest = 'sha256:seen';
export const difference =
    'plugins: run the install script of @spwn/setup: the preview showed it with a difference in its command';

// value: the steps of a job with a pack and a script run as administrator, which no press covered before a preview.
const steps = [
    {
        key: 'plugins',
        does: 'install ruff (1.0) with uv for @spwn/ruff',
        run: 'uv tool install ruff==1.0',
    },
    {
        key: 'plugins',
        does: 'run the install script of @spwn/setup:\necho set up',
        run: 'sh setup',
        root: true,
    },
    { key: 'settings', does: 'set the time zone', run: 'timedatectl set-timezone UTC' },
];

export const stepsOf = (fault: string) => (fault.startsWith('foreseen') ? { steps } : {});

const plugin = (name: string, version: string, admin: boolean) => ({
    name,
    summary: '',
    manager: 'uv',
    packages: [{ name, version }],
    admin,
    fetches: [],
    requires: [],
});

function previewed(fault: string) {
    return {
        file,
        target: { system: 'ubuntu' },
        plugins: [plugin('@spwn/ruff', '1.0', false), plugin('@spwn/setup', '2', true)],
        steps,
        values: [],
        sources: [],
        unknown: [
            { kind: 'held', key: '', says: 'what the image already holds' },
            ...(fault === 'foreseen open'
                ? [
                      {
                          kind: 'script',
                          key: '',
                          says: 'the script https://tools.example/install.sh serves',
                      },
                  ]
                : []),
        ],
        coverable: fault !== 'foreseen open',
        digest: seenDigest,
    };
}

// value: what an engine with a preview answers of it. An older one answers neither call.
export function foresees(fault: string, plan: () => object, machine: string) {
    if (!fault.startsWith('foreseen')) {
        return {};
    }
    const differences = fault === 'foreseen moved' ? [difference] : [];
    return {
        'machinefile.preview': () => previewed(fault),
        'machinefile.covered': () => ({
            machine,
            preview: seenDigest,
            covered: differences.length === 0,
            differences,
            changes: differences.map((says) => ({
                about: '@spwn/setup',
                key: 'plugins',
                kind: 'command',
                says,
            })),
            absent: [],
            plan: plan(),
        }),
    };
}
