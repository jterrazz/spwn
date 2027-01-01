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

export const stepsOf = (fault: string) => (fault.includes('foreseen') ? { steps } : {});

// value: the step that lets the new computer act on others, as a preview writes it: with no name yet.
const gift = (run: string) => ({
    key: 'spwn',
    does: 'let the computer create, change and delete machines',
    run,
});

// value: what the file gives each time it is previewed: in `foreseen gives later`, only once it was edited.
function giftsOf(fault: string, reads: number) {
    if (!fault.includes(' gives') || (fault.endsWith('later') && reads === 1)) {
        return [];
    }
    return [gift(fault.endsWith('unread') ? 'record scopes' : 'record scopes machines:manage ')];
}

const isOpen = (fault: string): boolean => fault.startsWith('foreseen open');

const plugin = (name: string, version: string, admin: boolean) => ({
    name,
    summary: '',
    manager: 'uv',
    packages: [{ name, version }],
    admin,
    fetches: [],
    requires: [],
});

function previewed(fault: string, reads: number) {
    return {
        file,
        target: { system: 'ubuntu' },
        plugins: [plugin('@spwn/ruff', '1.0', false), plugin('@spwn/setup', '2', true)],
        steps: [...steps, ...giftsOf(fault, reads)],
        values: [],
        sources: [],
        unknown: [
            { kind: 'held', key: '', says: 'what the image already holds' },
            ...(isOpen(fault)
                ? [
                      {
                          kind: 'script',
                          key: '',
                          says: 'the script https://tools.example/install.sh serves',
                      },
                  ]
                : []),
        ],
        coverable: !isOpen(fault) && !(fault === 'foreseen withdrawn' && reads > 1),
        digest: fault.endsWith('later') && reads > 1 ? 'sha256:later' : seenDigest,
    };
}

// value: what an engine with a preview answers of it. An older one answers neither call.
export function foresees(fault: string, plan: () => object, machine: string) {
    if (!fault.includes('foreseen')) {
        return {};
    }
    let reads = 0;
    const differences = fault.startsWith('foreseen moved') ? [difference] : [];
    return {
        'machinefile.preview': () => {
            reads += 1;
            return previewed(fault, reads);
        },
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
