import { describe, expect, test } from 'vitest';

import { Json } from '../../data/json.ts';
import { versioned } from '../version.ts';

// value: the release stamp is supplied here because the CLI stories compile a development build.
function asked(words: readonly string[], build: string): readonly [boolean, string] {
    const lines: string[] = [];
    const out = {
        write: (line: string) => {
            lines.push(line);
        },
    };
    const answered = versioned(words, { build, version: 'v1.2.3' }, out, new Json(out));
    return [answered, lines.join('')];
}

describe('version', () => {
    test('a stamped build writes its version, commit and day in both formats', () => {
        // Given - v1.2.3 built from a dated commit
        const build = 'abc1234 2026-12-15';

        // When - ask the CLI directly and after a command
        const plain = asked(['--version'], build);
        const command = asked(['machines', '--version'], build);
        const json = asked(['--json', '--version'], build);

        // Then - the two human replies agree and the JSON envelope separates all three fields
        expect(plain).toStrictEqual([true, 'v1.2.3 abc1234 2026-12-15\n']);
        expect(command).toStrictEqual([true, 'v1.2.3 abc1234 2026-12-15\n']);
        expect(json).toStrictEqual([
            true,
            '{"data":{"version":"v1.2.3","commit":"abc1234","day":"2026-12-15"},"citation":null,"machine":null}\n',
        ]);
    });

    test.each([
        { words: ['--version', 'now'] },
        { words: ['status'] },
        { words: ['machines', 'ssh', '--on', 'dev', '--version'] },
        { words: ['plugins', 'run', '--', 'jq', '--version'] },
        { words: ['--', '--version'] },
    ])('leaves $words for the command parser', ({ words }) => {
        // Given - a command or a flag meant for a different program
        const answer = asked(words, 'abc1234 2026-12-15');

        // Then - the version adapter writes nothing and leaves the command unhandled
        expect(answer).toStrictEqual([false, '']);
    });
});
