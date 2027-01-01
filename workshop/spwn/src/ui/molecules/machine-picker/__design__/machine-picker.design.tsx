import { defineStories } from '@jterrazz/design/workshop';

import { MachinePicker } from '../machine-picker';

export default defineStories({
    component: MachinePicker,
    topic: 'Commands',
    summary: 'Switch between one host and its own guests.',
    args: {
        host: { id: 'local', name: 'Mac Mini' },
        guests: [
            { id: 'dev', name: 'dev' },
            { id: 'books', name: 'books' },
        ],
        selected: 'local',
        onSelect: () => undefined,
    },
    states: { Guest: { selected: 'dev' }, Empty: { guests: [] } },
});
