import { forgetRoot, rootOnThisMac } from '@spwn/core/engine/engine';

describe('forget', () => {
    test('testTheEngineRunsNoSudoWhileNoPlanRunsOnThisMac', () => {
        // Given - no face draws the question of a plan, so no plan with an admin step runs on This Mac

        // Then - the engine has no ticket of sudo to give back, and hands its start nothing to run for it
        expect([rootOnThisMac, forgetRoot]).toStrictEqual([false, undefined]);
    });
});
