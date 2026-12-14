import type { RawExtension } from './shapes.ts';

// value: what each check found when it differs from "pass", by `machine:setting` (data.js `FOUND`).
export const FOUND: Readonly<
    Record<
        string,
        { readonly have: string; readonly kind?: 'Install' | 'Update'; readonly want?: string }
    >
> = {
    'development-linux:github': { have: 'Signed out since yesterday' },
    'development-macos:p:Node': { have: '24.10', want: '24.11.1', kind: 'Update' },
    'development-macos:p:xcodes': { have: 'missing', want: '1.6', kind: 'Install' },
    'mac-mini:diskfree': { have: '14 % free' },
    'macbook-pro:updates': { have: 'macOS 26.2 waits since Dec 9' },
};

// value: programs installed by hand and not declared: shown apart, never counted as drift (data.js `EXTRA`).
export const EXTRA: Readonly<
    Record<string, readonly { readonly have: string; readonly name: string }[]>
> = { 'development-macos': [{ name: 'ripgrep', have: '14.1' }] };

export const EXTENSIONS: readonly RawExtension[] = [
    { id: 'passwords', name: 'Passwords', ic: 'lock', all: 'One vault, 14 items' },
    {
        id: 'accounts',
        name: 'Accounts',
        ic: 'key',
        all: 'GitHub and npm, from the vault',
        here: {
            'development-linux': 'Its own GitHub sign-in',
            'tmp-bench4': 'None: a bench signs in to nothing',
            'tmp-desktop1-build': 'None: a bench signs in to nothing',
        },
    },
    {
        id: 'usage',
        name: 'Usage',
        ic: 'pulse',
        all: 'Every 2 s while watched, 60 s otherwise',
        tab: 'usage',
    },
    { id: 'storage', name: 'Storage', ic: 'disk', all: 'Read every 5 min', tab: 'storage' },
    {
        id: 'network',
        name: 'Network',
        ic: 'net',
        all: 'Tailnet only, no public port',
        hosts: { 'mac-mini-old': 'Tailnet only, SSH from the old cluster' },
        here: { 'web-server': 'Port 8080 shared on the tailnet' },
        tab: 'network',
    },
    {
        id: 'awake',
        name: 'Keep awake',
        ic: 'moon',
        hostOnly: 1,
        all: 'While machines run',
        hosts: {
            'mac-mini': 'Until 18:00, then while machines run',
            'macbook-pro': 'While it is plugged in',
        },
    },
    {
        id: 'virtual',
        name: 'Virtualization',
        ic: 'cube',
        hostOnly: 1,
        all: 'Keep 8 GB for macOS',
        hosts: {
            'mac-mini': 'Keep 9 GB for macOS',
            'macbook-pro': 'Keep 11 GB for macOS',
            'mac-mini-old': 'Keep 6 GB for macOS',
        },
    },
    {
        id: 'backups',
        name: 'Backups',
        ic: 'save',
        here: {
            'mac-mini': 'Time Machine, every hour',
            'development-linux': 'Every night at 03:00, 7 kept',
            'web-server': 'Every hour, 24 kept',
        },
        tab: 'backups',
    },
    {
        id: 'servers',
        name: 'Servers',
        ic: 'server',
        here: { 'web-server': 'Checked every 30 s', 'studio-infrastructure': 'Checked every 30 s' },
        tab: 'servers',
    },
];
