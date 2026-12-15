import { describe, expect, test } from 'vitest';

import { Json } from '../../../infrastructure/outbound/data/json.ts';
import { versioned } from '../../../infrastructure/outbound/terminal/version.ts';
import { Written } from '../__setup__/run.ts';

// value: what the program writes for some words, the build it baked in given, and whether it answered them.
function asked(words: readonly string[], build: string): readonly [boolean, string] {
    const out = new Written();
    const answered = versioned(words, { build, version: 'v1.2.3' }, out, new Json(out));
    return [answered, out.said];
}

describe('version', () => {
    // invariant: `--version` says the version then the build, the bare version for a run of the sources, and
    // `--version --json` the envelope the Json adapter writes of any document; other words are not answered here.
    test('testTheVersionSaysItsBuildAndAnswersJson', () => {
        // Given - a build baked in, none, and the envelope the Json adapter writes of the same document
        const envelope = new Written();
        new Json(envelope).answer({
            call: 'engine.version',
            document: { version: 'v1.2.3', commit: 'abc1234', day: '2026-12-15' },
            words: '',
        });

        // When - the version is asked alone, with --json, from the sources, and other words are given
        const told = [
            asked(['--version'], 'abc1234 2026-12-15'),
            asked(['--version'], ''),
            asked(['--json', '--version'], 'abc1234 2026-12-15'),
            asked(['--version', 'now'], 'abc1234 2026-12-15'),
            asked(['status'], 'abc1234 2026-12-15'),
        ];

        // Then - the build follows the version, the JSON is the adapter's envelope, and nothing else is answered
        expect(told).toStrictEqual([
            [true, 'v1.2.3 abc1234 2026-12-15\n'],
            [true, 'v1.2.3\n'],
            [true, envelope.said],
            [false, ''],
            [false, ''],
        ]);
        expect(envelope.said).toBe(
            '{"data":{"version":"v1.2.3","commit":"abc1234","day":"2026-12-15"},"citation":null,"machine":null}\n',
        );
    });
});
