import { defineStories } from '@jterrazz/design/workshop';
import { Button } from '@spwn/components/graphite';

import { PageHead } from '../page-head';

export default defineStories({
    component: PageHead,
    topic: 'Navigation',
    summary: 'A page title with optional metadata and actions.',
    stage: 'width',
    args: { title: 'Machinefiles' },
    states: {
        Described: { sub: 'Define a machine once. Spawn it anywhere.' },
        Action: { actions: <Button press={() => undefined}>New</Button> },
    },
});
