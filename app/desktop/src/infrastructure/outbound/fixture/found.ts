import type { RawExtension } from './shapes.ts';

// value: what each check found when it differs from "pass", by `machine:setting` (data.js `FOUND`).
export const FOUND: Readonly<
    Record<
        string,
        { readonly have: string; readonly kind?: 'Install' | 'Update'; readonly want?: string }
    >
> = {
    'domekitchen-linux:github': { have: 'Signed out since yesterday' },
    'domekitchen-macos:p:Node': { have: '24.10', want: '24.11.1', kind: 'Update' },
    'domekitchen-macos:p:xcodes': { have: 'missing', want: '1.6', kind: 'Install' },
    'mac-mini:diskfree': { have: '14% free' },
    'macbook-pro:updates': { have: 'macOS 26.2 waits since Dec 9' },
};

// value: programs installed by hand and not declared: shown apart, never counted as drift (data.js `EXTRA`).
export const EXTRA: Readonly<
    Record<string, readonly { readonly have: string; readonly name: string }[]>
> = { 'domekitchen-macos': [{ name: 'ripgrep', have: '14.1' }] };

export const EXTENSIONS: readonly RawExtension[] = [
    {
        id: 'accounts',
        name: 'Accounts',
        ic: 'key',
        says: 'Sign a machine in to the services its tools need.',
    },
    {
        id: 'usage',
        name: 'Activity',
        ic: 'pulse',
        says: 'See how hard a machine works, now and over the last hours.',
        tab: 'usage',
    },
    {
        id: 'storage',
        name: 'Storage',
        ic: 'database',
        says: 'See what a machine keeps and free what it can rebuild.',
        tab: 'storage',
    },
    {
        id: 'network',
        name: 'Ports',
        ic: 'arrows',
        says: 'See what listens on a machine and who can reach it.',
        tab: 'network',
    },
    {
        id: 'awake',
        name: 'Awake',
        ic: 'sun',
        hostOnly: 1,
        says: 'Keep a machine from sleeping while work runs on it.',
    },
    {
        id: 'servers',
        name: 'Servers',
        ic: 'server',
        says: 'Keep a machine running as a server, and check that it answers.',
        tab: 'servers',
    },
];
