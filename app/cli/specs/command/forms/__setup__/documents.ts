// value: one document of each presenter, by the call that answers it, as the engine sends it.
export const documents: Readonly<Record<string, unknown>> = {
    'devices.key': {
        fingerprint: 'SHA256:2bm3sY5bNj1Xzr8jFv6gNnz3vYhLx0Zc0p6nYq1c0aE',
        key: 'ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBA==',
        made: true,
    },
    'engine.notices': {
        body: 'machines.create is done, after 4 min',
        kind: 'act-ended',
        title: 'A long act ended',
    },
    'engine.use': {
        before: 'This Mac',
        machine: 'build',
        since: '2026-11-30T14:02:00Z',
        terminal: 't1',
    },
    'extensions.off': {
        extension: 'awake',
        on: false,
        widely: {
            beyond: ['studio'],
            machines: [
                {
                    changes: true,
                    from: 'all',
                    held: 'the lid is still held',
                    machine: 'This Mac',
                    state: 'off',
                },
                {
                    changes: false,
                    from: 'switch',
                    machine: 'dev',
                    says: 'its own choice is kept',
                    state: 'on',
                },
            ],
        },
    },
    'extensions.on': { extension: 'storage', machine: 'dev', on: true },
    'extensions.state': {
        extensions: [
            {
                choices: { default: 'on', switch: 'off' },
                from: 'switch',
                name: 'storage',
                off: ['storage is already off on dev'],
                state: 'off',
            },
            { name: 'ports', says: 'the file is gone', state: 'unread' },
        ],
        file: 'Machinefile',
        machine: 'dev',
        stopped: true,
        unread: ['a line of the file is not read: `telescope`'],
    },
    'extensions.unset': { extension: 'storage', from: 'all', machine: 'dev', on: false },
    'journal.show': {
        damaged: ['2026-11-30T09:02:00.000000000Z/000002'],
        lines: [
            {
                at: '2026-11-30T09:00:00Z',
                call: 'plugins.install',
                outcome: 'done',
                output: 'manager stdout and stderr',
            },
            {
                at: '2026-11-30T09:01:00Z',
                call: 'machine.delete',
                failure: 'machine.no-machine',
                outcome: 'refused',
            },
        ],
    },
    'machinefile.apply': {
        digest: '',
        file: 'Machinefile',
        machine: 'dev',
        steps: [{ does: 'greets', key: 'greeting', output: 'hello' }],
    },
    'machinefile.covered': {
        absent: ['plugins: install fonts'],
        changes: [
            {
                about: 'kit',
                key: '',
                kind: 'source',
                says: 'the pack kit changed since the preview',
            },
        ],
        covered: false,
        differences: ['the pack kit changed since the preview'],
        machine: 'dev',
        plan: {
            digest: '',
            file: 'Machinefile',
            machine: 'dev',
            steps: [{ does: 'greets', key: 'greeting', run: 'hello' }],
        },
        preview: '5e1f0c3a',
    },
    'machinefile.plan': {
        notices: [
            { key: 'plugins', says: 'the owner pinned node' },
            { key: 'tools', says: 'already supplied' },
        ],
        digest: '',
        file: 'Machinefile',
        machine: 'dev',
        steps: [{ does: 'greets', key: 'greeting', run: 'hello' }],
    },
    'machinefile.preview': {
        digest: '5e1f0c3a',
        file: '@spwn/developer',
        plugins: [
            {
                admin: true,
                fetches: ['https://tools.example/setup.tgz'],
                manager: 'apt',
                name: 'git',
                packages: [{ name: 'git', version: 'chosen at install' }],
                requires: ['curl'],
                summary: 'Version control.',
            },
        ],
        sources: [{ digest: 'sha256:2bm3', kind: 'pack', name: 'kit' }],
        steps: [{ does: 'install git', key: 'plugins', root: true, run: 'apt-get install git' }],
        target: { arch: 'arm64', by: 'image', distro: 'ubuntu', release: '24.04', system: 'linux' },
        coverable: true,
        unknown: [{ key: '', kind: 'held', says: 'what the image already holds' }],
        values: [{ from: '@spwn/developer', key: 'image', value: '@spwn/ubuntu-24.04' }],
    },
    'machinefile.validate': {
        files: [
            {
                file: 'Machinefile',
                refused: [
                    { place: 'greting', says: 'nothing owns that key', write: 'remove the key' },
                ],
            },
        ],
        valid: false,
    },
    'machinefile.update': {
        digest: '',
        file: 'Machinefile',
        machine: 'dev',
        steps: [{ does: 'greets', key: 'greeting', output: 'hello' }],
    },
    'machines.create': { name: 'dev', state: 'stopped' },
    'machines.edit': { name: 'dev', state: 'stopped' },
    'machines.list': {
        machines: [
            { name: 'dev', state: 'running' },
            { name: 'lab', state: 'stopped' },
        ],
    },
    'machines.restart': { name: 'dev', state: 'running' },
    'machines.show': {
        doubt: 'doubt:5e1f0c3a5e1f0c3a',
        name: 'dev',
        proof: 'unproved',
        seen: '5e1f0c3a5e1f0c3a',
        state: 'running',
    },
    'machines.start': { name: 'dev', state: 'running' },
    'machines.stop': { name: 'dev', state: 'stopped' },
    'machines.watch': { machines: [{ name: 'dev', state: 'running' }] },
    'memory.dump': {
        rows: [{ document: '{"name":"dev"}', key: 'dev', store: 'machine.machines' }],
    },
    'plugins.import': {
        absent: ['uv'],
        files: ['~/spwn-import/machinefile.yaml', '~/spwn-import/to-sort.yaml'],
        folder: '~/spwn-import',
        machine: 'This Mac',
        managers: ['brew', 'mise'],
        plugins: [
            { brought: false, manager: 'brew', packages: ['gh'], plugin: '@spwn/gh' },
            { brought: true, manager: 'mise', packages: ['node'], plugin: '@spwn/node' },
        ],
        unsorted: [
            { manager: 'brew', package: 'htop' },
            { manager: 'mise', package: 'python', version: '3.13.1' },
        ],
    },
    'rules.list': {
        rules: [
            { id: 'disk', kind: 'blocks', sentence: 'Keep space free.', on: true },
            {
                id: 'images',
                kind: 'acts',
                sentence: 'Remove images.',
                caveat: 'Check the disk.',
                on: false,
            },
        ],
        upkeep: '03:00',
    },
    'storage.free': { free: 445_011, machine: 'dev' },
    'images.delete': {
        download: { size: 5000, stays: 'dev may share its disk' },
        name: 'macos',
    },
    'storage.show': {
        free: 444_104,
        images: 2048,
        left: [
            {
                machines: ['dev'],
                ours: true,
                source: 'ghcr.io/x/a@sha256:1',
                stays: 'dev may share its disk',
            },
            {
                ours: false,
                size: 5000,
                source: 'ghcr.io/x/b@sha256:2',
                stays: 'Spwn did not fetch it',
            },
        ],
        machine: 'dev',
        rebuilt: [{ goes: 'npm cache', plugin: 'npm', size: 907 }],
        unread: [{ folder: '.cache/go-build', why: 'too-slow' }],
        used: 469_217,
    },
};
