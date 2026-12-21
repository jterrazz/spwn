import { given } from '../../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { installing, parsed, plugins, removal, zed } from '../../__setup__/bench.ts';
import { inWorld } from '../../__setup__/store.ts';

const context = background();
const tool = '@fleet/tool';
const plain = '@fleet/plain';
const refused = { exit: 100, output: '' };
const ok = { exit: 0, output: '' };

export type Manager = 'apt' | 'cask' | 'formula';
export type Operation = 'drop' | 'install' | 'key' | 'move' | 'remove' | 'repair';
export type Fault = 'fail' | 'omit' | 'residual' | 'throw' | { readonly owner: string };

export function requirements(by: Manager): readonly string[] {
    return by === 'apt' ? ['tool', 'tool-data', 'git'] : [by === 'cask' ? 'zed' : 'jq'];
}

// value: an independent account of who first supplied each live package.
function machine(by: Manager) {
    const file =
        by === 'apt'
            ? (plugins.get('tool') ?? '')
            : by === 'cask'
              ? zed
              : zed.replace('cask: zed', 'brew: jq');
    const beside = new Map([
        [tool, file],
        [plain, plugins.get('plain') ?? ''],
    ]);
    const dev = inWorld(by === 'apt' ? 'linux' : 'bare macos', { beside, store: false });
    const ours = new Set<string>();
    const owner = new Set<string>();
    const lost: string[] = [];
    const held = (name: string) => `${by}:${name}`;
    const present = (name: string) => dev.held.has(held(name));
    function supply(name: string) {
        if (!present(name)) {
            owner.add(name);
            dev.held.add(held(name));
        }
    }
    if (by === 'apt') {
        supply('git');
    } else {
        dev.held.add('brew');
    }
    return { dev, beside, file, by, ours, owner, lost, held, present, supply, residual: false };
}

type Model = ReturnType<typeof machine>;

function remove(model: Model, words: readonly string[], issue: Fault | undefined) {
    for (const name of model.by === 'apt' ? words.slice(4) : words.slice(-1)) {
        if (issue === 'residual') {
            if (name === 'tool-data') {
                model.dev.held.delete(model.held(name));
                model.residual = true;
            }
            continue;
        }
        if (model.owner.has(name)) {
            model.lost.push(name);
        }
        model.ours.delete(name);
        model.dev.held.delete(model.held(name));
    }
    return model.residual ? refused : ok;
}

function intercept(model: Model, call: (label: string) => Fault | undefined) {
    const { dev, owner, ours, present } = model;
    const { run } = dev;
    async function install(args: Parameters<typeof run>, issue: Fault | undefined) {
        const [, ...words] = args;
        const name = words.at(-1)?.split('=')[0] ?? '';
        if (typeof issue === 'object' && issue.owner === name && owner.has(name)) {
            return { exit: 1, output: 'already installed' };
        }
        if (issue === 'omit') {
            return ok;
        }
        const existing = present(name);
        const result = await run(...args);
        if (!existing && present(name)) {
            ours.add(name);
            if (name === 'tool-data') {
                model.residual = false;
            }
        }
        return result;
    }
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) => {
            const [, ...words] = args;
            const line = words.join(' ');
            const issue = call(line);
            if (issue === 'fail') {
                return refused;
            }
            if (line.startsWith('apt-get -s remove ')) {
                return {
                    exit: 0,
                    output: words
                        .slice(3)
                        .map((name) => `Remv ${name} [1.0]\n`)
                        .join(''),
                };
            }
            if (line.startsWith('brew uses --installed ')) {
                return ok;
            }
            if (line.startsWith('apt-get remove ') || line.includes('brew uninstall ')) {
                return remove(model, words, issue);
            }
            if (line.startsWith('apt-get install ') || line.includes('brew install ')) {
                return await install(args, issue);
            }
            const result = await run(...args);
            if (model.residual && words[0] === 'dpkg-query') {
                return {
                    ...result,
                    output: `${result.output}tool-data\tdeinstall ok config-files\n`,
                };
            }
            return result;
        },
    });
}

// value: every call on a healthy path in execution order, including record writes and deletes.
function watched(model: Model) {
    const trace: string[] = [];
    let position = -1;
    let fault: Fault = 'fail';
    function call(label: string): Fault | undefined {
        trace.push(label);
        if (trace.length !== position) {
            return undefined;
        }
        if (fault === 'throw') {
            throw new Error('disconnected');
        }
        if (typeof fault === 'object') {
            model.supply(fault.owner);
        }
        return fault;
    }
    const { shelf } = model.dev;
    shelf.putting = () => {
        if (call('put') === 'fail') {
            throw new Error('disk full');
        }
    };
    const forget = shelf.delete.bind(shelf);
    shelf.delete = async (...args) => {
        if (call('delete') === 'fail') {
            throw new Error('disk full');
        }
        await forget(...args);
    };
    intercept(model, call);
    return {
        trace,
        inject: (at: number, problem: Fault) => {
            trace.length = 0;
            position = at;
            fault = problem;
        },
    };
}

async function apply({ dev }: Model, wanted: string[], drop: boolean) {
    const key = dev.part.keys?.find((one) => one.name === 'plugins');
    try {
        const plan = await key?.prepare?.(
            context,
            dev,
            JSON.stringify(drop ? [] : wanted),
            drop ? wanted : [],
        );
        const result = await plan?.carry?.(
            given(context),
            async (ran, step) => await dev.run(ran, ...step.run()),
        );
        return result !== undefined && result[1] === undefined;
    } catch {
        return false;
    }
}

async function act(model: Model, op: Operation, multiple = false) {
    const { dev, by } = model;
    const wanted = multiple ? [tool, plain] : [tool];
    if (op === 'key' || op === 'drop') {
        return await apply(model, wanted, op === 'drop');
    }
    const args =
        op === 'move'
            ? ['plugins', 'move', '--on', 'dev', tool, '--to', by === 'formula' ? 'brew' : by]
            : op === 'remove'
              ? removal(...wanted)
              : installing(...wanted);
    const [exit] = await dev.command(...args);
    return exit === 0;
}

async function attempt(model: Model, op: Operation, multiple = false) {
    const { by, dev, present, ours, owner, lost } = model;
    const before = await dev.shelf.rows(context);
    const success = await act(model, op, multiple);
    const after = await dev.shelf.rows(context);
    const records = [...after.values()].map(parsed);
    const additions = records.flatMap((record) => record?.added ?? []);
    const required = requirements(by);
    const missing = (multiple ? [...required, 'plain'] : required).filter((name) => !present(name));
    const installingNow = op !== 'remove' && op !== 'drop';
    const completed = [...after].some(([key, raw]) => {
        const record = parsed(raw);
        return raw !== before.get(key) && record?.plugin === tool && record.begun !== true;
    });
    const errors = {
        lost,
        claimed: additions.filter((name) => owner.has(name)),
        forgotten: [...ours].filter((name) => !additions.includes(name)),
        falseSuccess: success && installingNow ? missing : [],
        falseRecord: completed && installingNow ? missing.filter((name) => name !== 'plain') : [],
    };
    if (Object.values(errors).some((items) => items.length > 0)) {
        throw new Error(`${op} broke ownership: ${JSON.stringify(errors)}`);
    }
    return success;
}

async function seed(model: Model, op: Operation) {
    const { by, dev, beside, file } = model;
    if (op === 'repair' || (op === 'move' && by === 'apt')) {
        if (by !== 'apt') {
            const previous = by === 'cask' ? 'zed' : 'jq';
            beside.set(tool, file.replace(previous, 'older'));
            const [exit] = await dev.command(...installing(tool));
            if (exit !== 0) {
                throw new Error('previous install failed');
            }
            beside.set(tool, file);
        }
        dev.fails.add(by === 'apt' ? 'apt-get install -y -qq tool-data=' : 'env HOMEBREW_');
        const success = await attempt(model, 'install');
        dev.fails.clear();
        if (success) {
            throw new Error('expected interrupted install');
        }
    } else if (op !== 'install' && op !== 'key' && !(await attempt(model, 'install'))) {
        throw new Error('initial install failed');
    }
}

export function walk(by: Manager) {
    const model = machine(by);
    const { dev, ours, owner, present, supply } = model;
    const { trace, inject } = watched(model);
    return {
        ours,
        supply,
        trace,
        inject,
        attempt: async (op: Operation, multiple = false) => await attempt(model, op, multiple),
        async seed(op: Operation) {
            await seed(model, op);
            trace.length = 0;
        },
        async finish(multiple = false) {
            inject(-1, 'fail');
            const repaired = await attempt(model, 'repair', multiple);
            const removed = await attempt(model, 'remove', multiple);
            const rows = await dev.shelf.rows(context);
            if (
                !repaired ||
                !removed ||
                ours.size > 0 ||
                ![...owner].every(present) ||
                rows.size > 0
            ) {
                throw new Error(
                    `unrecovered: ${JSON.stringify({ repaired, removed, ours: [...ours], owner: [...owner], rows: [...rows] })}`,
                );
            }
        },
    };
}
