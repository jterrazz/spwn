import {
    askedNoTerminal,
    cancelledWhileArmed,
    floodedPastBound,
    leftRunning,
} from '../../../__tests__/environment/system.ts';
import { interrupted, tooLoud } from '../../../contract/errors.ts';
import { integration } from '../cell.specification.ts';

const ends = 'testACommandEndsWithEverythingItStarted';

describe('ended', () => {
    test('testACommandHasNoTerminalToAskThrough', async () => {
        // Given - a program that tries the terminal, then says its number and waits for a word; its session read while it waits
        const result = await integration.call(async ({ cell }) => await askedNoTerminal(cell));
        const [ran, session, pid] = result.value;

        // Then - it found no terminal, and it leads a session of its own
        expect([ran, session]).toStrictEqual([{ errors: '', exit: 0, output: '' }, { value: pid }]);
    });

    test(`${ends}: a command that ends on its own takes what it left running with it`, async () => {
        // Given - a program that leaves a child running, the child holding a pipe the test reads to its end
        const result = await integration.call(async ({ cell }) => await leftRunning(cell));

        // Then - it answered, and the child it left is gone
        expect(result.value).toStrictEqual(['started', 0]);
    });

    test(`${ends}: an unattended command ends with what it started at the end of its context`, async () => {
        // Given - a program and its child that never end, and a context cancelled once both run
        const result = await integration.call(async ({ cell }) => await cancelledWhileArmed(cell));

        // Then - it was interrupted, and its child is gone
        expect(result.value).toStrictEqual([interrupted.code, 0]);
    });

    test(`${ends}: a read past its bound ends with what it started though a child holds the pipes`, async () => {
        // Given - a program that exits at once, leaving a child that floods its pipes, run under a bound
        const result = await integration.call(async ({ cell }) => await floodedPastBound(cell));

        // Then - it said too much, and its child is gone
        expect(result.value).toStrictEqual([tooLoud.code, 0]);
    });
});
