import { defineStories } from '@jterrazz/design/workshop';

import { Computer } from '../computer';

export default defineStories({
    component: Computer,
    topic: 'Commands',
    summary: 'Three physical layers identify the host and its guests.',
    stage: 'width',
    args: { active: true, host: true },
    states: {
        Linux: { host: false },
        MacOS: { host: false, mac: true },
        Stopped: { active: false, host: false },
    },
});
