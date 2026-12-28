import {
    endedByThree,
    environmentGiven,
    sessionLed,
} from '../../../__tests__/environment/root/acts.ts';
import { rootKept } from '../../../contract/errors.ts';
import { integration } from '../cell.specification.ts';

describe('real', () => {
    test("the child of a plan is given nothing of the engine's environment, by its path from the root", async () => {
        // Given - a start of the program that says its whole environment, from a test whose own is not empty
        const result = await integration.call(async () => await environmentGiven());

        // Then - it said nothing: no variable reached it
        expect(result.value).toBe('');
    });

    test('the child of a plan leads a session of its own, so a group of its own and no terminal', async () => {
        // Given - a start of a shell that says its process and the group it is in
        const result = await integration.call(async () => await sessionLed());
        const [pid, group] = result.value;

        // Then - it leads its group, which only a process that leads a session of its own does here
        expect([pid !== '', group]).toStrictEqual([true, pid]);
    });

    test('a child of a plan that exits with anything but 0 says it could not give the rights back', async () => {
        // Given - a child that gives the rights, then exits 3 once its input ends, and the plan ended
        const result = await integration.call(async ({ cell }) => await endedByThree(cell));

        // Then - it says the rights were kept
        expect(result.value).toBe(rootKept.code);
    });
});
