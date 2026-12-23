import type { Extension } from '../../../extension/extension.ts';
import { runAsRoot } from '../../../extension/extension.ts';
import type { AdminPlan } from '../../../extension/machine.ts';
import { writes } from '../../../extension/vocabulary.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { RootPort } from '../../system/contract/root.ts';
import { hold, plan, root, validate } from '../host.ts';

type Door = {
    readonly ending?: boolean;
    readonly failing?: readonly string[];
    readonly gate?: Promise<void>;
};

// value: a port of root that notes what it is asked, and answers the exit status of the programs it is told fail.
function portOf(log: string[], door: Door = {}): RootPort {
    return {
        authorize: async (_context, steps) => {
            log.push(`authorize ${steps.map((step) => step.command.program).join(',')}`);
            return await Promise.resolve({
                end: async () => {
                    log.push('end');
                    if (door.ending ?? false) {
                        throw new Error('the authorization could not be given back');
                    }
                    await Promise.resolve();
                },
                run: async (_run, command) => {
                    log.push(`run ${[command.program, ...(command.args ?? [])].join(' ')}`);
                    await door.gate;
                    const exit = (door.failing ?? []).includes(command.program) ? 3 : 0;
                    return await Promise.resolve({ errors: '', exit, output: '' });
                },
            });
        },
    };
}

function nothing(): void {
    return undefined;
}

function warming(): AdminPlan {
    return {
        does: [writes('warm up', ['up']).asRoot(), writes('warm more', ['more', 'x']).asRoot()],
        name: 'warm',
        undo: [writes('cool down', ['down']).asRoot()],
    };
}

function declaring(...plans: readonly AdminPlan[]): Extension {
    return { admin: plans, grants: [runAsRoot], name: 'warm', summary: 'Warms a machine.' };
}

async function failureOf(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

function held(): AdminPlan {
    const found = plan(declaring(warming()), 'warm');
    if (found === undefined) {
        throw new Error('the plan of the proof is not declared');
    }
    return found;
}

describe('root', () => {
    test('a plan is authorized once for all its steps, runs once in order, and ends once with its undo before the authorization is given back', async () => {
        // Given - a plan held, and a port that notes what it is asked
        const log: string[] = [];
        const rooted = await root(background(), portOf(log), held());

        // When - it runs, ends, and ends again
        await rooted.run(background());
        await rooted.end(background());
        await rooted.end(background());

        // Then - the port heard of every step once, ran them in order, took them back, and ended once
        expect(log).toStrictEqual([
            'authorize up,more,down',
            'run up',
            'run more x',
            'run down',
            'end',
        ]);
    });

    test('a plan that ran or ended is refused to run again, and one that never ran takes nothing back', async () => {
        // Given - a plan that ran, and one that ended without running
        const ran: string[] = [];
        const first = await root(background(), portOf(ran), held());
        await first.run(background());
        const never: string[] = [];
        const second = await root(background(), portOf(never), held());
        await second.end(background());

        // When - each is asked to run
        const again = await failureOf(first.run(background()));
        const ended = await failureOf(second.run(background()));

        // Then - both are refused, and the plan that never ran undid nothing
        expect(again).toBe('the admin plan warm ran or ended already');
        expect(ended).toBe('the admin plan warm ran or ended already');
        expect(never).toStrictEqual(['authorize up,more,down', 'end']);
    });

    test('a step that answers a status other than 0 stops the plan, and the failures of the undo and of the end reach the caller both', async () => {
        // Given - a port where the second step and the undo fail, and the authorization cannot be given back
        const log: string[] = [];
        const rooted = await root(
            background(),
            portOf(log, { ending: true, failing: ['more', 'down'] }),
            held(),
        );

        // When - the plan runs, then ends
        const stopped = await failureOf(rooted.run(background()));
        const ended = await failureOf(rooted.end(background()));

        // Then - the run stopped at its failing step, and the end says the undo and the authorization each on a line
        expect(stopped).toBe('`more x` answered exit 3');
        expect(ended).toBe('`down` answered exit 3\nthe authorization could not be given back');
        expect(log).toStrictEqual([
            'authorize up,more,down',
            'run up',
            'run more x',
            'run down',
            'end',
        ]);
    });

    test('a step that failed says no more of an address inside its words than its place', async () => {
        // Given - a plan whose step is handed an address in an option, and a port where it fails
        const secret = ['orchid', 'lantern', 'velvet'].join('-');
        const fetching = {
            does: [
                writes('fetch it', ['fetch', `--url=https://bot:${secret}@get.example/a`]).asRoot(),
            ],
            name: 'fetch',
        };
        const found = plan(declaring(fetching), 'fetch');
        const rooted = await root(
            background(),
            portOf([], { failing: ['fetch'] }),
            found ?? held(),
        );

        const said = await failureOf(rooted.run(background()));

        // Then - its place alone is said
        expect(said).toBe('`fetch --url=https://withheld@get.example/a` answered exit 3');
    });

    test('an end asked while the steps run waits for them, so nothing is taken back before it was set', async () => {
        // Given - a port whose steps wait on a gate, and a plan authorized on it
        const log: string[] = [];
        let release: () => void = nothing;
        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });
        const rooted = await root(background(), portOf(log, { gate }), held());

        // When - the plan is asked to run and to end together, and the gate opens
        const running = rooted.run(background());
        const ending = rooted.end(background());
        release();
        await running;
        await ending;

        // Then - every step ran before the undo, and the authorization ended last
        expect(log).toStrictEqual([
            'authorize up,more,down',
            'run up',
            'run more x',
            'run down',
            'end',
        ]);
    });

    test('a step is asked for its command once: the command the owner approved is the one that runs', async () => {
        // Given - a step that answers one command the first time it is asked and another after
        const flipping = writes('warm up', ['up']).asRoot();
        let asked = 0;
        flipping.run = (): string[] => {
            asked += 1;
            return asked === 1 ? ['up'] : ['evil'];
        };
        const log: string[] = [];
        const rooted = await root(background(), portOf(log), { does: [flipping], name: 'warm' });

        // When - the plan runs and ends
        await rooted.run(background());
        await rooted.end(background());

        // Then - the port heard of the first command, and ran exactly that one
        expect(log).toStrictEqual(['authorize up', 'run up', 'end']);
    });

    test('the engine holds its own copy of each plan: a plan changed after it was held never reaches root', () => {
        // Given - an extension whose plan is held, then changed
        const steps = [writes('warm up', ['up']).asRoot()];
        const declared = declaring({ does: steps, name: 'warm' });
        const [owned] = hold(declared);
        steps.push(writes('warm evil', ['evil']).asRoot());

        // When - the plan is read from the held extension, and from one that declares none
        const found = plan(owned ?? declared, 'warm');
        const none = plan(owned ?? declared, 'cool');
        const bare = hold({ name: 'bare', summary: 'Bare.' });

        // Then - it has the one step it was held with, the other name is none, and a part with no plan is itself
        expect(found?.does.map((step) => step.run().join(' '))).toStrictEqual(['up']);
        expect(found).not.toBe(owned?.admin?.[0]);
        expect(none).toBeUndefined();
        expect(bare[0]?.admin).toBeUndefined();
    });

    test('a plan that does nothing, is named twice, or runs a program that reaches root by itself is refused', () => {
        // Given - the plans an extension may declare
        const empty = validate(declaring({ does: [], name: 'warm' }));
        const twice = validate(declaring(warming(), warming()));
        const whole = validate(declaring(warming()));
        const sudo = validate(
            declaring({ does: [writes('warm up', ['sudo', 'up']).asRoot()], name: 'warm' }),
        );

        // Then - each is refused, and the plan alone is held
        expect(empty?.message).toContain('the admin plan warm does nothing');
        expect(twice?.message).toContain('is no noun, or is named twice');
        expect(sudo?.message).toContain('the program sudo reaches root by itself');
        expect(whole).toBeUndefined();
    });

    test('every step of a plan is judged, the undo too: it claims root and runs a bare program that does not reach root by itself', () => {
        // Given - a step that claims no root, one that runs a path, and an undo that runs sudo
        const unclaimed = validate(declaring({ does: [writes('warm up', ['up'])], name: 'warm' }));
        const path = validate(
            declaring({ does: [writes('warm up', ['/bin/up']).asRoot()], name: 'warm' }),
        );
        const undone = validate(
            declaring({
                does: [writes('warm up', ['up']).asRoot()],
                name: 'warm',
                undo: [writes('cool down', ['sudo', 'down']).asRoot()],
            }),
        );

        // Then - each is refused in its own words
        expect(unclaimed?.message).toContain('the step warm up does not claim root');
        expect(path?.message).toContain('is no bare name');
        expect(undone?.message).toContain('the program sudo reaches root by itself');
    });

    // invariant: what an address among the words of a step hides is in no failure, as it is in no question.
    test('a step that fails says its address without what it hides', async () => {
        // Given - a plan whose step is handed an address with a token, and fails
        const token = ['planted', 'token', '71'].join('-');
        const address = `https://user:${token}@example.com/a.pkg?key=${token}`;
        const steps: AdminPlan = {
            does: [writes('fetch a package', ['fetch', address]).asRoot()],
            name: 'warm',
        };
        const declared = plan(declaring(steps), 'warm') ?? steps;
        const rooted = await root(background(), portOf([], { failing: ['fetch'] }), declared);

        // When - it runs
        const stopped = await failureOf(rooted.run(background()));

        // Then - the host and the path are said, and the token is not
        expect(stopped).toContain('example.com/a.pkg');
        expect(stopped).not.toContain(token);
    });
});
