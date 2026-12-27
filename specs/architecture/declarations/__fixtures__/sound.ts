import type { Declared, Program } from '../../__setup__/declared/declared.ts';

// value: one call of the sound program, every field it does not say left as a call that reads and names no place.
export function call(given: Partial<Declared> & Pick<Declared, 'at' | 'name'>): Declared {
    return { confirm: 'undefined', far: false, here: false, inputs: {}, mark: 'reads', ...given };
}

// value: the smallest program that keeps every rule of the declarations: a call that destroys, says what it
// loses and answers its plan, a call that reads, one that acts with the reason it plans nothing written, a far call that judges the path it takes by its `here`, a call that reads
// though its verb changes with its reason written, and a far call whose input is named a place and is none, with its.
export function sound(): Program {
    return {
        calls: [
            call({
                at: 'packages/core/machine/machine/contract/machines.ts#remove',
                confirm: 'function',
                far: true,
                inputs: { name: { path: false } },
                mark: 'plans',
                name: 'machines.delete',
            }),
            call({ at: 'packages/core/machine/machine/contract/machines.ts#list', far: true, name: 'machines.list' }),
            call({
                at: 'packages/core/machine/machine/contract/machines.ts#create',
                inputs: { mount: { path: false }, name: { path: false } },
                mark: 'plans',
                name: 'machines.create',
            }),
            call({
                at: 'packages/core/machine/machine/contract/machines.ts#start',
                far: true,
                inputs: { name: { path: false } },
                mark: 'plans',
                name: 'machines.start',
            }),
            call({
                at: 'packages/core/machine/machinefile/contract/machinefile.ts#planOf',
                far: true,
                here: true,
                inputs: { machinefile: { path: true } },
                name: 'machinefile.plan',
            }),
            call({
                at: 'packages/primitives/library/contract/library.ts#edit',
                inputs: { name: { path: false } },
                name: 'library.edit',
            }),
            call({
                at: 'packages/extensions/machines/ports/contract/ports.ts#declare',
                far: true,
                inputs: { port: { path: false }, url: { path: false } },
                mark: 'acts',
                name: 'ports.declare',
            }),
            call({ at: 'packages/extensions/machines/accounts/contract/signins.ts#list', far: true, name: 'accounts.list' }),
        ],
        notAPlace: {
            'ports.declare':
                '`--url` is the address a route is reached at, kept in the machine\'s table and never opened by this Mac',
        },
        readsThough: {
            'library.edit': 'it answers the path of a file of yours, which the editor the face opens changes',
        },
        unplanned: {
            'ports.declare': 'it lists a route something else opened, and opens none',
        },
    };
}

// value: the sound program with one call changed, the others as they were.
export function changed(name: string, change: Partial<Declared>): Program {
    const program = sound();
    return {
        ...program,
        calls: program.calls.map((one) => (one.name === name ? { ...one, ...change } : one)),
    };
}

// value: the sound program with one call more.
export function added(one: Declared): Program {
    const program = sound();
    return { ...program, calls: [...program.calls, one] };
}
