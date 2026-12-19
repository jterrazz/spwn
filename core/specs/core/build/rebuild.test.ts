import { settled } from '@spwn/test/double';

import { fleet, released } from '../__setup__/machines.ts';

afterEach(settled);
describe('rebuild', () => {
    afterEach(released);

    test('the composed command refuses before even listing the guests or changing memory', async () => {
        // Given - a local machine and the exact former approval
        const on = await fleet([{ name: 'dev', running: true }]);
        const before = await on.rows();
        const plain = await on.run('machines', 'rebuild', 'dev');
        const typed = await on.run('machines', 'rebuild', 'dev', '--confirm', 'dev');
        // Then - the denial is independent of the target and the hypervisor journal stays empty
        const denied = [2, '', 'machine.rebuild-unavailable: rebuild is not available yet: it needs identity-bound hypervisor ports'];
        expect([plain, typed]).toStrictEqual([denied, denied]);
        expect(on.asked).toStrictEqual([]);
        expect(await on.rows()).toStrictEqual(before);
    });
});
