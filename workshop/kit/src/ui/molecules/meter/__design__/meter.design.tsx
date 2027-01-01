import { defineStories } from '@jterrazz/design/workshop';

import { Meter } from '../meter';

export default defineStories({
    component: Meter,
    topic: 'Charts',
    summary: 'Capacity and its readable equivalent.',
    stage: 'width',
    args: { max: 100, value: 42, text: '42 %', wide: true },
    states: { High: { high: true, text: '94 %', value: 94 }, Empty: { value: 0, text: '0 %' } },
});
