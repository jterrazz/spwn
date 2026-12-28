import { settled } from '@spwn/test/double';

import { technologyCases } from '../../../__tests__/environment/contract.ts';
import { modelOf } from '../../../__tests__/hypervisor/model.adapter.ts';
import type { Model } from '../../../__tests__/hypervisor/model.adapter.ts';
import { binary, data } from '../../../__tests__/hypervisor/places.ts';
import { hosting } from '../../../__tests__/hypervisor/told.ts';
import { createTart } from '../../../internal/infrastructure/tart/own.ts';

const opened: Model[] = [];

const onTheModel = technologyCases(async (...laid) => {
    const model = modelOf(
        laid.map((one) => ({ name: one.name ?? '', running: one.running === true })),
    );
    opened.push(model);
    return await Promise.resolve(createTart(model.runner, data, binary, hosting));
}).map((one) => [one.name, one] as const);

describe('tart', () => {
    afterEach(settled);

    test.each(onTheModel)(
        'testTartKeepsTheContractOfTheTechnologyOnTheModel: %s',
        async (_, one) => {
            // Given - the adapter of `tart` over the double of `tart`, laid with the guests the case names

            // When - the case acts on it and reads what it holds
            const [got, want] = await one.run();
            const unanswered = opened.splice(0).flatMap((model) => model.findings);

            // Then - it answers what every adapter of the technology must, and the double answered every run of it
            expect([got, unanswered]).toStrictEqual([want, []]);
        },
    );
});
