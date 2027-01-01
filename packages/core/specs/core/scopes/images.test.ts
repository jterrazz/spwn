import { settled } from '@spwn/test/double';

import { planning } from '../../../kernel/call/planning.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { released } from '../__setup__/machines.ts';
import { asking } from './__setup__/asking.ts';
import { applied, manages, scoped } from './__setup__/scoped.ts';

const builds = `build-${'1'.repeat(8)}`;

const laid = [
    { name: 'dev', running: false, whole: true },
    { name: 'lab', running: false, whole: true },
    { name: 'base', recorded: false, running: false, whole: true },
    { name: builds, recorded: false, running: false, whole: true },
    { name: `next-${builds}`, running: false, whole: true },
    { name: 'macos', running: false, whole: true },
];

// value: the record Spwn keeps of the image base, which it built.
const record = JSON.stringify({
    fetched: '2026-11-30T00:00:00Z',
    kind: 'image-record',
    machinefile: '@spwn/base',
    name: 'base',
    sealed: true,
    source: `ghcr.io/cirruslabs/ubuntu@sha256:${'2'.repeat(64)}`,
    system: 'linux',
});

const encoder = new TextEncoder();
const planted = [{ document: encoder.encode(record), key: 'base', store: 'machine.images' }];

const options = { guests: { registry: 'base', resizes: true }, planted };

afterEach(settled);

describe('images', () => {
    afterEach(released);

    test('no machine copies another by naming it as an image, itself and the guests of a build included', async () => {
        // Given - dev may manage, lab goes by another name since, a build left two guests, and a machine has the name of an image
        const on = await scoped(manages, laid, options);
        await applied(on);
        const renamed = await on.run('machines', 'edit', 'lab', '--name', 'photos');
        const rows = await on.rows();
        const before = rows.length;
        const { calls } = asking(on);
        const ran = on.asked.length;

        // When - dev makes one from each, then asks for the plan of it
        const plan = planning(background());
        const answers: string[] = [];
        for (const image of ['lab', 'LAB', 'photos', 'dev', 'macos', builds, `next-${builds}`]) {
            const made = { image, name: 'copy' };
            answers.push(
                await calls('machines.create', made),
                await calls('machines.create', made, plan),
            );
        }

        // Then - each is refused, and neither a guest nor a record is left
        expect(renamed[0]).toBe(0);
        expect(answers.filter((one) => !one.includes('machine.no-image'))).toStrictEqual([]);
        expect(on.asked.slice(ran).filter(([verb]) => verb === 'clone')).toStrictEqual([]);
        const after = await on.rows();
        expect(after).toHaveLength(before);
    });

    test('a guest the owner made by hand is no image a machine may name', async () => {
        // Given - dev may manage, and Spwn has no record of base
        const on = await scoped(manages, laid, { ...options, planted: [] });
        await applied(on);

        // When - dev names it
        const made = await asking(on).calls('machines.create', { image: 'base', name: 'new' });

        // Then - it is refused
        expect(made).toContain('machine.no-image');
    });

    test('a machine makes one from an image Spwn has, and the owner still copies a machine', async () => {
        // Given - dev may manage
        const on = await scoped(manages, laid, options);
        await applied(on);

        // When - dev names the image, and the owner names lab
        const made = await asking(on).calls('machines.create', { image: 'base', name: 'new' });
        const copied = await on.run('machines', 'create', 'copy', '--image', 'lab');

        // Then - both are made
        expect(made).toContain('"id":"new"');
        expect(copied[0]).toBe(0);
        expect(copied[1]).toContain('copy');
    });
});
