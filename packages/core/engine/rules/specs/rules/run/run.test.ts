import { context, setup } from '../../../__tests__/rules/calls.ts';

const disk = async () => await Promise.resolve({ free: 20, total: 100 });
const bench = async () => await Promise.resolve(true);

function night() {
    const {
        call,
        lines,
        rules: { actions },
    } = setup();
    const ran: string[] = [];
    const enable = async (rule: string) =>
        await call('rules.enable', { rule }, rule === 'old-benches' || rule === 'images');
    const aged = {
        made: '2020-01-01T00:00:00Z',
        completed: '2020-01-01T00:00:00.001Z',
        eligible: true,
    };
    const target = {
        creation: async () => await Promise.resolve('this-mac'),
        host: true,
        at: new Date(2026, 11, 13, 3),
        hour: async (): Promise<string | undefined> => undefined,
        differs: async () => await Promise.resolve(true),
        security: async () => {
            ran.push('secure');
        },
        alone: () => () => undefined,
        machines: async () =>
            await Promise.resolve([
                { id: 'keep', image: 'used', ...aged, stopped: true, ephemeral: false },
                { id: 'busy', image: 'busy', ...aged, stopped: false, ephemeral: true },
                {
                    id: 'young',
                    image: 'young',
                    ...aged,
                    eligible: false,
                    completed: new Date(2026, 11, 12, 3).toISOString(),
                    stopped: true,
                    ephemeral: true,
                },
                { id: 'old', image: 'old', ...aged, stopped: true, ephemeral: true },
            ]),
        images: async () =>
            await Promise.resolve(
                ['used', 'busy', 'young', 'idle'].map((name) => ({ name, guest: name })),
            ),
        remove: async ({ id }: { id: string }) => {
            ran.push(id);
        },
        free: async ({ name: id }: { name: string }) => {
            ran.push(id);
        },
    };
    return { actions, enable, lines, ran, target };
}

async function first(): Promise<void> {
    const { actions, enable, lines, ran, target } = night();
    await actions.night(context, target);
    expect([lines, ran]).toStrictEqual([[], []]);
    for (const id of ['security', 'old-benches', 'images', 'difference']) {
        await enable(id);
    }
    await actions.night(context, { ...target, hour: async () => await Promise.resolve('04:00') });
    await actions.night(context, { ...target, hour: async () => await Promise.resolve('never') });
    await actions.night(context, { ...target, at: new Date(2026, 11, 13, 4) });
    expect([lines, ran]).toStrictEqual([[], []]);
    await actions.night(context, target);
    await actions.night(context, target);
    expect(ran).toStrictEqual(['secure', 'old', 'idle']);
    expect(lines.map((line) => line.rule)).toStrictEqual([
        'difference',
        'security',
        'old-benches',
        'images',
    ]);
    const difference = await actions.findings(context, target.differs);
    const matches = await actions.findings(context, async () => await Promise.resolve(false));
    expect([difference.length, matches]).toStrictEqual([1, []]);
}

async function second(): Promise<void> {
    const { actions, enable, ran, target } = night();
    await enable('images');
    await actions.night(context, { ...target, at: new Date(2026, 11, 14, 3) });
    await actions.night(context, { ...target, host: false });
    await actions.night(context, { ...target, alone: () => undefined });
    expect(ran).toStrictEqual([]);
}

async function third(): Promise<void> {
    const { actions, enable, lines } = night();
    const off = [await actions.disk(context, 6, disk), await actions.denied(context, bench), lines];
    expect(off).toStrictEqual(['', false, []]);
    await enable('disk');
    await enable('accounts');
    const result1 = await actions.disk(context, 5, disk);
    expect(result1).toBe('');
    const result2 = await actions.disk(context, 6, disk);
    expect(result2).toContain('14');
    const refused = await actions.denied(context, bench);
    const allowed = await actions.denied(context, async () => await Promise.resolve(false));
    expect([refused, allowed]).toStrictEqual([true, false]);
}

// value: two images nothing used when the night began, each held by itself: `held` is one an act holds then, `made` the
// image of a machine made since. It answers what was freed, and what the engine held as it was.
async function freed({ held = '', made = '' }: { held?: string; made?: string }) {
    const { actions, enable, target } = night();
    const holding: string[] = [];
    const seen: string[] = [];
    let reads = 0;
    await enable('images');
    await actions.night(context, {
        ...target,
        alone: (...images: readonly string[]) => {
            const release = () => {
                holding.splice(0);
            };
            holding.push(...images.filter((name) => name !== held));
            return images.includes(held) ? undefined : release;
        },
        free: async ({ name }: { name: string }) => {
            await Promise.resolve(seen.push(`${name} under ${holding.join(', ')}`));
        },
        images: async () =>
            await Promise.resolve(['idle', 'spare'].map((name) => ({ name, guest: name }))),
        machines: async () => {
            reads += 1;
            const [one] = await target.machines();
            return one === undefined || reads === 1 || made === '' ? [] : [{ ...one, image: made }];
        },
    });
    return seen;
}

async function failures(): Promise<void> {
    const { actions, enable, lines, target } = night();
    await enable('security');
    const failing = {
        ...target,
        security: async () => {
            throw new Error('manager failed');
        },
    };
    await actions.night(context, { ...failing, at: new Date(2026, 11, 13, 3, 5) });
    expect(lines).toStrictEqual([]);
    await actions.night(context, { ...failing, at: new Date(2026, 11, 13, 3, 4) });
    await actions.night(context, failing);
    expect(lines).toStrictEqual([
        { at: '2026-12-13T03:00:00Z', rule: 'security', outcome: 'failed' },
    ]);
}

const hour = async () => await Promise.resolve('23:59');

async function midnight() {
    const { actions, enable, ran, target } = night();
    await enable('images');

    await actions.night(context, { ...target, hour, at: new Date(2026, 11, 14, 0, 4) });
    expect(ran).toStrictEqual([]);
    await actions.night(context, { ...target, hour, at: new Date(2026, 11, 14, 0, 3) });
    expect(ran).toStrictEqual(['idle']);
    await actions.night(context, { ...target, hour, at: new Date(2026, 11, 13, 23, 59) });
    expect(ran).toStrictEqual(['idle']);
}

describe('run', () => {
    test.each([
        ['nothing changed', {}, ['idle under idle', 'spare under spare']],
        ['a machine was made from it since', { made: 'idle' }, ['spare under spare']],
        ['an act holds it', { held: 'idle' }, ['spare under spare']],
    ])('the night frees each image under its own hold: %s', async (_when, since, expected) => {
        // Given - two images nothing used as the night began, and what happened since

        // When - the night cleans them up
        const seen = await freed(since);

        // Then - only what is still unused, and held, was freed
        expect(seen).toStrictEqual(expected);
    });

    test('sunday at 23:59 includes Monday until 00:04 and claims Sunday once', midnight);

    test('a failed attempt in the window is recorded once', failures);

    test('nothing runs while off or before the overriding hour, and a night is taken once', first);

    test('only Sunday and only a host holding the turn can reclaim images', second);

    test('disk and account checks are opt-in and retain the exact 15 percent boundary', third);

    test('night, findings and vault checks use the same local choices', async () => {
        // Given - an exception to the fleet and two extra guest rules
        const { target, ran } = night();
        const {
            call,
            rules: { actions },
        } = setup(undefined, async (_context, machine) => await Promise.resolve(`${machine}@1`));
        await call('rules.enable', { rule: 'difference' });
        for (const [rule, choice] of [
            ['security', 'on'],
            ['accounts', 'on'],
            ['difference', 'off'],
        ]) {
            await call('rules.choose', { rule, choice, machine: 'dev' }, true);
        }

        // When - two guests reach the same upkeep hour
        for (const machine of ['dev', 'other']) {
            await actions.night(context, {
                ...target,
                host: false,
                creation: async () => await Promise.resolve(`${machine}@1`),
            });
        }

        // Then - only the guest has each override
        expect(ran).toStrictEqual(['secure']);
        const denied = await actions.denied(context, bench, 'dev');
        const other = await actions.denied(context, bench, 'other');
        const quiet = await actions.findings(context, bench, 'dev');
        const raised = await actions.findings(context, bench, 'other');
        expect([denied, other, quiet, raised.length]).toStrictEqual([true, false, [], 1]);
    });
});
