import type { Context } from '../../../../kernel/confirmation/context.ts';
import { identityOf } from '../../contract/hypervisor.ts';
import type {
    Hypervisor as Contract,
    Guest,
    Made,
    Session,
    Size,
    Sized,
    Verification,
} from '../../contract/hypervisor.ts';
import { unpinned } from '../../contract/modes.ts';
import { meaningful } from '../domain/console.ts';
import { pinned } from '../domain/source.ts';
import { bounded } from './bounded.ts';
import { ChangedError, checked } from './expected.ts';
import type { Technology } from './gateway/technology.ts';
import { Power } from './power.ts';

export class Hypervisor extends Power implements Contract {
    readonly #made = new Map<string, string>();

    readonly verify: NonNullable<Contract['verify']>;

    constructor(
        technology: Technology,
        verify: (context: Context, opened: Contract, asked: Verification) => Promise<Session>,
    ) {
        super(technology);
        this.verify = async (context, asked) => await verify(context, this, asked);
    }

    // invariant: legacy completion can claim only a receipt this instance obtained at creation.
    readonly identity: NonNullable<Contract['identity']> = async (context, name, issue) => {
        const actual = await identityOf(this.technology, context, name);
        return issue === true && this.#made.get(name) !== actual ? '' : actual;
    };
    async guests(context: Context): Promise<readonly Guest[]> {
        return await this.technology.guests(context);
    }

    // invariant: a source not pinned by its digest is refused before the technology is asked anything, and a guest
    // fetched under a name holds no proof.
    async fetch(context: Context, name: string, source: string): Promise<Made> {
        if (!pinned(source)) {
            throw unpinned.of(source);
        }
        await this.drop(context, name);
        const made = await this.technology.fetch(context, name, source);
        this.#made.set(name, made.identity);
        return made;
    }

    async console(context: Context, name: string, lines: number): Promise<readonly string[]> {
        const { console, said } = await this.technology.console(context, name);
        return [...meaningful(console, lines), ...meaningful(said, lines)];
    }

    async create(context: Context, name: string, from: string, expected?: string): Promise<Made> {
        await this.drop(context, name);
        await checked(this, context, { name: from, expected }, false);
        const made = await this.technology.create(context, name, from, expected);
        if (!made.identity || made.identity === expected) {
            throw new ChangedError(name);
        }
        this.#made.set(name, made.identity);
        return made;
    }
    async delete(context: Context, name: string, expected?: string): Promise<void> {
        const target = { name, expected };
        await checked(this, context, target, false);
        await this.drop(context, name);
        await checked(this, context, target, false);
        await this.technology.delete(context, name, expected);
        this.#made.delete(name);
    }
    async rename(context: Context, from: string, to: string, expected?: string): Promise<void> {
        const target = { name: from, expected };
        await checked(this, context, target, false);
        await this.drop(context, from);
        await this.drop(context, to);
        await checked(this, context, target, false);
        await this.technology.rename(context, from, to, expected);
        this.#made.delete(from);
        await checked(this, context, { name: to, expected }, false);
    }
    async resize(context: Context, name: string, size: Size, expected?: string): Promise<void> {
        const target = { name, expected };
        await checked(this, context, target, false);
        await this.technology.resize(context, name, size, expected);
        await checked(this, context, target, false);
    }

    async sized(context: Context, name: string): Promise<Sized> {
        return await this.technology.sized(context, name);
    }

    readonly exec: Contract['exec'] = async (context, name, command, limit) => {
        if (typeof limit !== 'object') {
            return await bounded(context, this.technology, { command, name, within: limit });
        }
        const { expected, within } = limit;
        if (!expected) {
            throw new ChangedError(name);
        }
        const target = { name, expected };
        const exec: Technology['exec'] = async (asked, guest, words) => {
            await checked(this, asked, target, true);
            const ran = await this.technology.exec(asked, guest, words, expected);
            await checked(this, asked, target);
            return ran;
        };
        return await bounded(context, { exec }, { command, name, within });
    };
}
