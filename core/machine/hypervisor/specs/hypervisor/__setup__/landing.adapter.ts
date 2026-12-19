import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import type { Disk } from '../../__setup__/disk.ts';
import { configured } from './places.ts';
import { none } from './told.ts';

export const pathOf = (name: string): string => `vms/vms/${name}`;

// value: the files a successful Tart clone places and a rename carries as one directory.
export function lay(place: Disk, name: string, config = '{"os":"linux"}'): void {
    place.lay(`${pathOf(name)}/disk.img`, name, 0o600);
    if (config !== '') {
        place.lay(configured(name), config, 0o600);
    }
}

export function land(place: Disk, command: Command, config?: string) {
    const [verb, from = '', to = ''] = command.args ?? [];
    if (verb === 'clone') {
        lay(place, to, config);
    }
    if (verb === 'rename') {
        place.rename(pathOf(from), pathOf(to));
    }
}

function words(command: Command): [string, string, string] {
    const [verb = '', from = '', to = ''] = command.args ?? [];
    return [verb, from, to];
}

// value: a runner that actually moves disks. A hook can install an unrelated guest before the verb answers.
export class Landing {
    readonly guests = new Set<string>();
    readonly acts: string[] = [];
    readonly place: Disk;
    stage = '';
    after?: (verb: string, name: string) => boolean;

    constructor(place: Disk, ...names: string[]) {
        this.place = place;
        for (const name of names) {
            lay(place, name);
            this.guests.add(name);
        }
    }

    move(from: string, to: string) {
        this.place.rename(pathOf(from), pathOf(to));
        this.guests.delete(from);
        this.guests.add(to);
    }

    swap(name: string) {
        this.move(name, 'actual');
        this.move('other', name);
    }

    answer(command: Command): Ran {
        const [verb, from, to] = words(command);
        if (verb === 'list') {
            const output = JSON.stringify(
                [...this.guests].map((Name) => ({ Name, Source: 'local', Running: false })),
            );
            return { ...none(command), output };
        }
        const name = verb === 'clone' || verb === 'rename' ? to : from;
        this.acts.push(verb);
        if (verb === 'clone') {
            this.stage = name;
            lay(this.place, name);
            this.guests.add(name);
        }
        if (verb === 'rename') {
            if (this.guests.has(to)) {
                return { errors: `target VM ${to} already exists`, exit: 1, output: '' };
            }
            this.move(from, to);
        }
        if (verb === 'delete') {
            this.move(name, 'removed');
        }
        return this.after?.(verb, name) === false
            ? { errors: 'interrupted', exit: 1, output: '' }
            : none(command);
    }
}

export function stageOf(commands: readonly (readonly string[])[]): string {
    const stage = commands.find((args) => args[0] === 'clone')?.[2];
    if (stage?.startsWith('spwn-clone-') !== true) {
        throw new Error('Expected a one-use clone name.');
    }
    return stage;
}
