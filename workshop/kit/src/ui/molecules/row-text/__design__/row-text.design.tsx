import { defineStories } from '@jterrazz/design/workshop';

import { RowText } from '../row-text';

export default defineStories({
    component: RowText,
    topic: 'Layout',
    summary: 'The name of a row and its optional explanation.',
    stage: 'width',
    args: { title: 'Local device' },
    states: { Detailed: { detail: 'Last seen 2 minutes ago' } },
});
