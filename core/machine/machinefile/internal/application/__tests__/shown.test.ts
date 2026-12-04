import { writes } from '../../../../../kernel/step/step.ts';
import { digest } from '../shown.ts';

describe('shown', () => {
    test('the digest of a plan is the oracle digest of the same plan, byte for byte', () => {
        // Given - a plan with no step, and one with an admin step and a step that takes back, words a page would escape
        const admin = writes('install <git> & keep it', [
            'apt-get',
            'install',
            '-y',
            'git',
        ]).asRoot();
        const back = writes('take back hello', ['say', '"a', 'b"', 'é']);

        // When - each is digested
        const digests = [
            digest('dev', 'first.yaml', []),
            digest('dev', 'kept.yaml', [
                { key: 'admin', removes: false, step: admin },
                { key: 'greeting', removes: true, step: back },
            ]),
        ];

        // Then - each is what the oracle's `domain.Digest` answers for it (Go, `__legacy__/go`, plan amendment 124 (c))
        expect(digests).toStrictEqual(['e2635d325187cf00', '080eb21c0a6df0ac']);
    });
});
