import { defineStories } from '@jterrazz/design/workshop';

import { Segments } from '../segments';

export default defineStories({
    component: Segments,
    topic: 'Controls',
    summary: 'Choose one value from a short list.',
    stage: 'width',
    args: {
        label: 'View',
        items: [
            { id: 'files', label: 'Files' },
            { id: 'cards', label: 'Cards' },
        ],
        selected: 'cards',
        onSelect: () => undefined,
    },
    states: {
        Files: { selected: 'files' },
        Blocked: {
            items: [
                { id: 'cards', label: 'Cards' },
                { id: 'files', label: 'Files', disabled: true },
            ],
        },
    },
});
