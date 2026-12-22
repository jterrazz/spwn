import type { Message, Writer } from '../../../application/gateway/output.ts';
import type { Header as Said } from '../../../application/gateway/terminal.ts';
import { accent, person, reset } from './terminal.ts';
import type { Reader } from './terminal.ts';

// value: the hour of a time on this Mac's clock, as the header of a person says it.
export function hour(at: Date): string {
    return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

// value: the header said on the stream of refusals, so the answers stay what they are without `use`: its sentence for
// a person and the one for a pipe, by their id in `messages.yaml`, and the hour of a time on this Mac's clock.
export class Header implements Said {
    readonly err: Writer;
    readonly hour: (at: Date) => string;
    readonly reader: Reader;
    readonly said: Readonly<Record<string, Message>>;

    constructor(header: {
        readonly err: Writer;
        readonly hour: (at: Date) => string;
        readonly reader: Reader;
        readonly said: Readonly<Record<string, Message>>;
    }) {
        this.err = header.err;
        this.hour = header.hour;
        this.reader = header.reader;
        this.said = header.said;
    }

    // invariant: a person reads the header in the accent, the hour on this Mac's clock, then one empty line; a pipe
    // reads its one plain line.
    working(machine: string, since: Date): void {
        if (this.reader === person) {
            const said = (this.said['working-on']?.says ?? '')
                .replaceAll('{machine}', machine)
                .replaceAll('{at}', this.hour(since));
            this.err.write(`${accent}${said}${reset}\n\n`);
            return;
        }
        this.err.write(
            `${(this.said['working-on-plain']?.says ?? '').replaceAll('{machine}', machine)}\n`,
        );
    }

    // invariant: the editor is said in one line before it opens, in the accent for a person, plain for a pipe.
    editing(editor: string, file: string): void {
        const said = (this.said['editor-default']?.says ?? '')
            .replaceAll('{editor}', editor)
            .replaceAll('{file}', file);
        this.err.write(this.reader === person ? `${accent}${said}${reset}\n` : `${said}\n`);
    }

    // invariant: the rename is said in one line before the header, in the accent for a person, plain for a pipe.
    renamed(before: string, machine: string): void {
        const said = (this.said['use-renamed']?.says ?? '')
            .replaceAll('{before}', before)
            .replaceAll('{machine}', machine);
        this.err.write(this.reader === person ? `${accent}${said}${reset}\n` : `${said}\n`);
    }
}
