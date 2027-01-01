import { defineStories } from '@jterrazz/design/workshop';

import { SearchButton } from '../search-button';

export default defineStories({
    component: SearchButton,
    topic: 'Navigation',
    summary: 'Open command search in the sidebar or the collapsed workspace.',
    args: {
        opensDialog: true,
        shortcutKeys: 'Meta+K Control+K',
        shortcut: '⌘K',
        onPress: () => undefined,
    },
    states: { Sidebar: { variant: 'field' }, Compact: { children: 'Find a machine' } },
});
