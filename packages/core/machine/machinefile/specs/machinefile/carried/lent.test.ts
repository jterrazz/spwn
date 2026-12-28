import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { steppingOn } from '../../../../../kernel/call/stepping.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { Carrier } from '../../../__tests__/machinefile/carrier.ts';
import {
    admin,
    greeting,
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
} from '../../../__tests__/machinefile/proofs.ts';
import { Held } from '../../../__tests__/machinefile/root.adapter.ts';
import { compose } from '../../../composition.ts';

// value: a guest whose applies lend, and how many of its commands and of root's ran inside each loan.
function lending(dev: Machine, root: Held): readonly number[] {
    const loans: number[] = [];
    dev.commandContext = steppingOn(background(), async (part) => {
        const before = dev.ran.length + root.ran.length;
        const ran = await part();
        loans.push(dev.ran.length + root.ran.length - before);
        return ran;
    });
    return loans;
}

describe('lent', () => {
    afterEach(settled);

    // invariant: every step an apply runs inside a guest, its own or a key's, as the user or as root, runs inside one
    // loan of the turn, and nothing else of the apply does.
    test.each([
        ['the steps of a key', 'greeting: hello\n', 1],
        ['the admin steps of a key', 'admin: lift\n', 2],
        ['the steps a key carries, one of them as root', 'carried: [hello, lift]\n', 2],
    ])('an apply lends the turn for %s', async (_case, Machinefile, steps) => {
        // Given - a guest and a file whose plan holds the steps
        const project = await projectOf({ Machinefile });
        const root = new Held();
        const keys = [greeting, admin, new Carrier().key()];
        const dev = machineOf('dev', compose(project.files, keys, root.port));
        dev.hosted();
        const loans = lending(dev, root);
        const words = ['machinefile', 'apply', '--on', 'dev', 'Machinefile', '--yes'];

        // When - its plan is shown, then applied
        const shown = refusedOf(await dev.command(...words));
        const before = loans.length;
        const [exit] = await dev.command(...words, '--seen', shownDigest(shown));

        // Then - the plan lent nothing, and each step ran alone in a loan
        expect([before, exit, loans]).toStrictEqual([0, 0, Array.from({ length: steps }, () => 1)]);
    });
});
