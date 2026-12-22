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

// invariant: `--version` says the version then the build, the bare version for a run of the sources, and
// `--version --json` the envelope the Json adapter writes of any document, after the words of a command too; words of a
// command alone, a flag of one, and `--version` after a lone `--`, are not answered here.
function versionEnvelope(): void {
    const envelope = new Written();
    new Json(envelope).answer({
        call: 'engine.version',
        document: { version: 'v1.2.3', commit: 'abc1234', day: '2026-12-15' },
        words: '',
    });

    const bare = new Written();
    new Json(bare).answer({
        call: 'engine.version',
        document: { version: 'v1.2.3', commit: '', day: '' },
        words: '',
    });

    const told = [
        asked(['--version'], 'abc1234 2026-12-15'),
        asked(['--version'], ''),
        asked(['--json', '--version'], 'abc1234 2026-12-15'),
        asked(['--version', 'now'], 'abc1234 2026-12-15'),
        asked(['status'], 'abc1234 2026-12-15'),
        asked(['machines', '--version'], 'abc1234 2026-12-15'),
        asked(['machines', 'list', '--json', '--version'], ''),
        asked(['machines', 'ssh', '--on', 'dev', '--version'], ''),
        asked(['plugins', 'run', '--', 'jq', '--version'], ''),
        asked(['--', '--version'], 'abc1234 2026-12-15'),
    ];

    expect(told).toStrictEqual([
        [true, 'v1.2.3 abc1234 2026-12-15\n'],
        [true, 'v1.2.3\n'],
        [true, envelope.said],
        [false, ''],
        [false, ''],
        [true, 'v1.2.3 abc1234 2026-12-15\n'],
        [true, bare.said],
        [false, ''],
        [false, ''],
        [false, ''],
    ]);
    expect(envelope.said).toBe(
        '{"data":{"version":"v1.2.3","commit":"abc1234","day":"2026-12-15"},"citation":null,"machine":null}\n',
    );
}

describe('version', () => {
    test('testTheVersionSaysItsBuildAndAnswersJson', versionEnvelope);
});
