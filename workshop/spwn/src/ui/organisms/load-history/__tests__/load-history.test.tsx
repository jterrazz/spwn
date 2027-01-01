import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/load-history.design';
import { LoadHistory } from '../load-history';

verify('LoadHistory', story, story.args);

describe('LoadHistory', () => {
    test('a missing signal is never a measured zero', () => {
        // Given - the feature has no fresh machine reading
        const markup = renderToStaticMarkup(
            <LoadHistory reading={{ kind: 'missing', reason: 'Device offline' }} />,
        );
        // Then - the label survives and no chart or fabricated number is drawn
        expect(markup).toContain('Device offline');
        expect(markup).not.toContain('0%');
        expect(markup).not.toContain('<svg');
    });
});
