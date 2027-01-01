import { defineStories } from '@jterrazz/design/workshop';

import { Mini } from '../mini';

export default defineStories({
    component: Mini,
    topic: 'Identity',
    summary: 'Compact device silhouette for the machine tree.',
    args: { host: true, mac: true },
    states: { Linux: { host: false, mac: false }, MacOS: { host: false } },
});
