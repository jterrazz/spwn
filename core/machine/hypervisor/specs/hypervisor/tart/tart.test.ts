import { settled } from '@spwn/test/double';

import { createTart } from '../../../internal/infrastructure/tart/own.ts';
import { technologyCases } from '../../__setup__/contract.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { lay } from '../__setup__/landing.adapter.ts';
import { machineOf, Model } from '../__setup__/model.adapter.ts';
import { binary, data } from '../__setup__/places.ts';
import { hosting } from '../__setup__/told.ts';

const opened: Model[] = [];

async function provision(model: Model, names: readonly string[]) {
    if (names.length === 0) {
        return createTart(model.runner, data, binary, hosting);
    }
    const place = await disk();
    for (const name of names) {
        lay(place, name);
    }
    return createTart(model.runner, data, binary, hosting).reads(place.files);
}

const onTheModel = technologyCases(async (...laid) => {
    const machine = machineOf(
        laid.map((one) => ({ name: one.name ?? '', running: one.running === true })),
    );
    const model = new Model(machine);
    opened.push(model);
    return await machine.hosted(
        provision(
            model,
            laid.map((one) => one.name ?? ''),
        ),
    );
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
