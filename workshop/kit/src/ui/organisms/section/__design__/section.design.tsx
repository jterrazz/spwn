import { defineStories } from '@jterrazz/design/workshop';
import { Row, RowText } from '@spwn/components/graphite';

import { Section } from '../section';

export default defineStories({
    component: Section,
    topic: 'Layout',
    summary: 'Group rows under a heading with an optional explanation.',
    stage: 'width',
    args: {
        title: 'Devices',
        children: (
            <Row>
                <RowText detail="Local device" title="Mac Mini" />
            </Row>
        ),
    },
    states: {
        Bare: { bare: true },
        Described: { description: 'Hosts available in this workspace.' },
        Padded: { pad: true },
    },
});
