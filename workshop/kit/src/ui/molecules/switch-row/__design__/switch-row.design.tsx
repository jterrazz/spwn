import { defineStories } from '@jterrazz/design/workshop';

import { SwitchRow } from '../switch-row';

export default defineStories({
    component: SwitchRow,
    topic: 'Controls',
    summary: 'A setting that can be unavailable independently of its value.',
    stage: 'width',
    args: { title: 'Open at login', state: { checked: true, onChange: () => undefined } },
    states: {
        Off: { state: { checked: false, onChange: () => undefined } },
        Unavailable: { state: { reason: 'Only the Spwn app can change this.' } },
        Detailed: { detail: 'Start the app when you sign in.' },
    },
});
