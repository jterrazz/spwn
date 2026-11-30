import type { Space } from '@spwn/extension';

type Recorded = {
    readonly entries: readonly { readonly label: string; readonly mark: string }[];
    readonly title?: string;
};

/** The groups of the tree of each space, as the recording of this adapter holds them, each entry by its label and its mark, the group of the machines empty in its place; written by `make skeleton-generate` from `specs/navigation/navigation.read.json`. */
export const recorded: Readonly<Record<Space, readonly Recorded[]>> = {
    agent: [
        {
            entries: [
                { label: 'Overview', mark: 'grid' },
                { label: 'Library', mark: 'library' },
            ],
        },
        {
            entries: [
                { label: 'Agents', mark: 'agent' },
                { label: 'Teams', mark: 'team' },
                { label: 'Sandboxes', mark: 'box' },
            ],
            title: 'Workforce',
        },
        {
            entries: [{ label: 'Bridge', mark: 'link' }],
            title: 'Extensions',
        },
    ],
    machine: [
        {
            entries: [
                { label: 'Overview', mark: 'grid' },
                { label: 'Library', mark: 'library' },
            ],
        },
        {
            entries: [],
            title: 'Machines',
        },
        {
            entries: [
                { label: 'Activity', mark: 'pulse' },
                { label: 'Storage', mark: 'disk' },
                { label: 'Ports', mark: 'arrows' },
                { label: 'Accounts', mark: 'key' },
                { label: 'Awake', mark: 'sun' },
                { label: 'Automations', mark: 'layers' },
            ],
            title: 'Extensions',
        },
    ],
    os: [
        {
            entries: [
                { label: 'Overview', mark: 'grid' },
                { label: 'Library', mark: 'library' },
            ],
        },
        {
            entries: [
                { label: 'Studios', mark: 'globe' },
                { label: 'Projects', mark: 'folder' },
                { label: 'Workflows', mark: 'flow' },
            ],
            title: 'Work',
        },
        {
            entries: [{ label: 'Wiki', mark: 'book' }],
            title: 'Knowledge',
        },
        {
            entries: [
                { label: 'Specs', mark: 'specs' },
                { label: 'Design', mark: 'shapes' },
            ],
            title: 'Extensions',
        },
    ],
};
