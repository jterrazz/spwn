import type { StoryDeclaration } from '@jterrazz/design/workshop';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

export function verify<T extends object>(
    name: string,
    story: StoryDeclaration<T>,
    defaults: NoInfer<T>,
) {
    const cases = Object.entries({ Default: {}, ...story.states });

    test.each(cases)(`${name} %s`, (_state, patch) => {
        // Given - the typed default and the selected state
        const props = { ...defaults, ...patch };
        // Then - the component renders without an engine or router
        expect(renderToStaticMarkup(createElement(story.component, props))).not.toBe('');
    });
}
