import { describe, expect, test } from 'vitest';

import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

describe('places', () => {
    test('whether an extension is on says what decided it, and is read again once it is turned', async () => {
        // Given - storage turned off for development-linux alone
        const engine = holding();
        const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
        heard(fleet.devices);
        engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
        const follow = fleet.standing?.('storage', 'm1');
        const reads = follow === undefined ? [] : heard(follow);
        engine.of('extensions.state')[0]?.tell(
            line({
                answer: {
                    extensions: [
                        {
                            choices: { default: 'on', switch: 'off' },
                            from: 'switch',
                            name: 'storage',
                            state: 'off',
                        },
                    ],
                    file: '',
                    machine: 'm1',
                    stopped: false,
                    unread: [],
                },
            }),
        );

        // When - the choice is taken back
        const before = valueOf(last(reads));
        const run = fleet.run(
            { inputs: { extension: 'storage', on: 'm1' }, name: 'extensions.unset' },
            { kind: 'yes' },
        );
        await Promise.resolve();
        engine.of('extensions.unset')[0]?.tell(line({ answer: {} }));
        await run;

        // Then - what stood, and one more read
        expect(before).toStrictEqual({ default: 'on', from: 'switch', own: 'off', state: 'off' });
        expect(engine.of('extensions.state').map(({ input }) => input)).toStrictEqual([
            { extension: 'storage', machine: 'm1' },
            { extension: 'storage', machine: 'm1' },
        ]);
    });

    test('a port shared beyond its machine is told with its link, though nothing lists it as listening', () => {
        // Given - one share
        const { engine, fleet } = told();
        const reads = heard(fleet.network('m1'));
        engine.of('ports.list')[0]?.tell(
            line({
                answer: {
                    listening: [],
                    shares: [{ link: 'https://dev.example.ts.net', port: 3000, to: 'private' }],
                },
            }),
        );

        // Then - its port, its link and who can use it
        expect(valueOf(last(reads))).toMatchObject({
            ports: [],
            shares: [{ link: 'https://dev.example.ts.net', port: 3000 }],
        });
    });
});
