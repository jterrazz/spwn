import {
    closeSync,
    mkdtempSync,
    openSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { placed } from '../../__setup__/placed.js';

const made: string[] = [];

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

describe('placed', () => {
    test('leaves a run that opened the file before with the whole file it opened', () => {
        // Given - a stand-in a run has opened, then placed again by another worker
        const folder = mkdtempSync(join(tmpdir(), 'placed-'));
        made.push(folder);
        const at = join(folder, 'spwn-opened');
        writeFileSync(at, '#!/bin/sh\nexit 7\n', { mode: 0o755 });
        const opened = openSync(at, 'r');
        placed(at, '#!/bin/sh\nexit 0\n', 0o755);

        // Then - the run still reads the file it opened, whole, and the place holds the new one alone
        expect(readFileSync(opened, 'utf8')).toBe('#!/bin/sh\nexit 7\n');
        closeSync(opened);
        expect(readFileSync(at, 'utf8')).toBe('#!/bin/sh\nexit 0\n');
        expect(readdirSync(folder)).toStrictEqual(['spwn-opened']);
    });
});
