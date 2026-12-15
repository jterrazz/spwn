import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { expecting, library } from '../__setup__/library.ts';

const context = background();

describe('expected', () => {
    afterEach(settled);

    test.each([
        ['{"filevault":"on","screen-lock":"5m"}', []],
        ['{"firewall":"on"}', 'no plugin of the Library gives the check firewall'],
        ['{"filevault":"yes"}', 'the check filevault never answers yes: write one of on, off'],
        [
            '{"lights":"on"}',
            'the check lights names no read, and this build holds none under that name',
        ],
        ['{"filevault":true}', 'json: filevault holds a yes or no, not a text'],
    ])('testTheKeyChecksPlansNoStepAndRefusesWhatNothingReads: %s', async (wanted, said) => {
        // Given - the brick over the store and a plugin whose check names no read
        const odd =
            "kind: plugin\nsummary: 'A lamp.'\nchecks:\n    - name: lights\n      summary: 'Whether the lights are on.'\n      fix: 'Turn them on.'\n";
        const part = compose(undefined, [], undefined, {
            checked: { declared: expecting({}), ...library({ '@fleet/lamp': odd }) },
        });
        const dev = newMachine('dev', part);
        const [owner] = part.keys ?? [];

        // When - the key is asked whether it reads the document, then for its plan
        const refused = owner?.accepts?.(wanted)?.message;
        const planned =
            refused ??
            (await owner
                ?.plan?.(context, dev, wanted)
                .catch((error: unknown) =>
                    error instanceof Error ? error.message : String(error),
                ));

        // Then - it plans no step, ever, and refuses a check nothing reads or a value it never answers
        expect([owner?.name, planned, dev.ran]).toStrictEqual(['checks', said, []]);
    });
});
