import { defineStories } from '@jterrazz/design/workshop';

import { Tabs } from '../tabs';

export default defineStories({
    component: Tabs,
    topic: 'Navigation',
    summary: 'Navigate between related sections without changing context.',
    stage: 'width',
    args: {
        arrows: { left: { icon: '‹', label: 'Previous' }, right: { icon: '›', label: 'Next' } },
        items: [
            { id: 'files', label: 'Files' },
            { id: 'templates', label: 'Templates' },
            { id: 'images', label: 'OS Images' },
        ],
        label: 'Machinefiles',
        open: 'files',
        pick: () => undefined,
    },
    states: { Templates: { open: 'templates' }, Images: { open: 'images' } },
});
