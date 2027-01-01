import { defineStories } from '@jterrazz/design/workshop';

import { Mascot } from '../../mascot/mascot';
import { Brand } from '../brand';

export default defineStories({
    component: Brand,
    topic: 'Navigation',
    summary: 'The lowercase product name at the head of the workspace.',
    args: { mark: <Mascot />, children: 'spwn' },
    states: { Linked: { href: '#/' } },
});
