import { describe, expect, test } from 'vitest';

import { engineFleet } from '../fleet.ts';
import { clock, heard, holding, line } from './bench.ts';

describe('defaults', () => {
    test('only reads image and size from the selected Machinefile', () => {
        // Given - a local Library file with a non-default image
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });
        const reads = fleet.defaults && heard(fleet.defaults('@spwn/web'));
        const requests = engine.of('machinefile.explain');

        // Then - the exact image and three declared resources reach the sheet
        expect(requests.map((one) => one.input)).toStrictEqual(
            ['image', 'size'].map((key) => ({ file: '@spwn/web', machine: 'This Mac', key })),
        );
        requests[0]?.tell(line({ answer: { values: [{ key: 'image', value: '@spwn/debian' }] } }));
        requests[1]?.tell(
            line({
                answer: {
                    values: [{ key: 'size', value: { cpus: 3, memory: '6G', disk: '90G' } }],
                },
            }),
        );
        expect(reads?.at(-1)).toMatchObject({
            kind: 'read',
            value: { image: 'debian', cpus: '3', memory: '6G', disk: '90G' },
        });
    });
});
