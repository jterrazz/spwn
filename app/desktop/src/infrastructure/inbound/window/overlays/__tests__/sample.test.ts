import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { SAMPLE } from '../sample.tsx';

describe('sample', () => {
    test('the command of the sample is the one command the process runs in a machine', () => {
        // Given - the commands the process lets through
        const native = readFileSync(
            new URL('../../../../../../native/src/machines.rs', import.meta.url),
            'utf8',
        );
        const runs = /pub const RUNS: [^=]*= \[(?<runs>.*)\];/u.exec(native)?.groups?.runs ?? '';

        // Then - they are the sample alone, word for word
        expect(JSON.parse(`[${runs.replaceAll('&[', '[')}]`)).toStrictEqual([[...SAMPLE]]);
    });
});
