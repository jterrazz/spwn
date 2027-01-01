import type { StoryDeclaration } from '@jterrazz/design/workshop';

import { flows } from './flows';

export type Values = Record<string, unknown>;
export type Entry = {
    id: string;
    group: string;
    name: string;
    level: string;
    story?: StoryDeclaration<Values>;
    flow?: (typeof flows)[number];
};
const sources = import.meta.glob<{ default: StoryDeclaration<Values> }>(
    ['../kit/src/**/__design__/*.design.tsx', '../spwn/src/**/__design__/*.design.tsx'],
    { eager: true },
);
const title = (name: string) =>
    name
        .split('-')
        .map((x) => x.charAt(0).toUpperCase() + x.slice(1))
        .join(' ');
export const stories = Object.entries(sources).map(([path, { default: story }]) => {
    const parts = path.split('/').filter((part) => part !== '__design__');
    const slug = parts.at(-2);
    const parent = parts.at(-3);
    if (slug === undefined || parent === undefined) {
        throw new Error(`Invalid story location: ${path}`);
    }
    const level = title(parent);
    return {
        name: title(slug),
        id: `${parts[1]}/${slug}`,
        group: parts[1] === 'kit' ? level : level === 'Screens' ? 'Views' : 'Product UI',
        level,
        story,
    };
});
export const index: Entry[] = [
    { id: 'overview', name: 'Overview', group: 'Foundations', level: 'Foundations' },
    { id: 'tokens', name: 'Theme & tokens', group: 'Foundations', level: 'Foundations' },
    ...stories,
    ...flows.map((flow) => ({
        id: `flow/${`${flow.group}-${flow.name}`.toLowerCase().replaceAll(/[^a-z0-9]+/gu, '-')}`,
        group: flow.group,
        name: flow.name,
        level: 'Scenarios',
        flow,
    })),
];
