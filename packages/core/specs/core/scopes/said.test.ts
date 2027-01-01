import { settled } from '@spwn/test/double';

import { strict } from '../../../extension/strict.ts';
import { plan } from '../../../machine/machinefile/contract/documents.ts';
import { ask } from '../__setup__/ask.ts';
import { released } from '../__setup__/machines.ts';
import { applied, file, lay, manages, planned, says, scoped, uses } from './__setup__/scoped.ts';

// value: what the window shows of a longer sentence: up to its last end within 80 characters, or the whole of it.
function shown(does: string): string {
    const end = [...does.matchAll(/; |: |, /gu)].findLast(({ index }) => index <= 80);
    return does.length <= 80 || end === undefined ? does : does.slice(0, end.index);
}

const long = 'a-machine-with-a-rather-long-name';
const holds = {
    manage: 'may delete or create or change machines and run commands in them',
    use: 'may run commands in machines and start or stop them',
    view: 'may only look at machines',
};

afterEach(settled);

describe('said', () => {
    afterEach(released);

    test.each([
        ['machines:manage', 'dev', manages, holds.manage],
        ['machines:use', 'dev', uses, holds.use],
        ['machines:manage', long, manages, holds.manage],
        ['machines:use', long, uses, holds.use],
    ])('the window shows the whole of %s for %s', async (_, name, text, right) => {
        // Given - a file that gives it
        const on = await scoped(text, [{ name, running: true }]);

        // When - it is planned
        const [first = ''] = says(
            strict(await ask(on, 'machinefile', 'plan', '--on', name, file), plan),
        );

        // Then - the cut keeps the right whole
        expect(shown(first)).toContain(`${name} ${right}`);
    });

    test('the window shows the whole of a scope withdrawn', async () => {
        // Given - a machine that manages the others, and a file that no longer says it
        const on = await scoped(manages);
        await applied(on);
        lay(on, 'poem: hello\n');

        // When - it is planned
        const [first = ''] = says(await planned(on));

        // Then - the cut keeps what is left, and what it could do
        expect(shown(first)).toContain(
            `dev ${holds.view}; it could delete or create or change them`,
        );
    });
});
