import { readFileSync } from 'node:fs';

import { themeValues } from '#theme-values';

const css = readFileSync(
    new URL('../packages/ui/components/package/src/graphite/float.css', import.meta.url),
    'utf8',
);
export const themes = themeValues(css);
