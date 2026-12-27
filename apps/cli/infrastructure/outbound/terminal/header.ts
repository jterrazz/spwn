import { formerly } from '@spwn/core/engine/engine/contract/preferences';

import type { Message, Writer } from '../../../application/gateway/output.ts';
import type { Opening, Header as Said } from '../../../application/gateway/terminal.ts';
import { accent, person, reset } from './terminal.ts';
import type { Reader } from './terminal.ts';

// value: the hour of a time on this Mac's clock, as the header of a person says it.
export function hour(at: Date): string {
    return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

// value: the terminal a process runs in, whatever its streams are sent to; one that cannot be written says nothing.
export function screened(shown: (bytes: Uint8Array) => unknown): Writer {
    return {
        write: (text) => {
            shown(new TextEncoder().encode(text));
        },
    };
}

// value: the header said on the stream of refusals, so the answers stay what they are without `use`: its sentence for
// a person and the one for a pipe, by their id in `messages.yaml`, and the hour of a time on this Mac's clock.
// invariant: with that stream sent elsewhere, each is said on the terminal itself too, so a person who typed a command
// always reads on the screen which machine it runs on.
export class Header implements Said {
    readonly err: Writer;
    readonly hour: (at: Date) => string;
    readonly reader: Reader;
    readonly said: Readonly<Record<string, Message>>;
    readonly screen: undefined | Writer;

    constructor(header: {
        readonly err: Writer;
        readonly hour: (at: Date) => string;
        readonly reader: Reader;
        readonly said: Readonly<Record<string, Message>>;
        readonly screen?: Writer;
    }) {
        this.err = header.err;
        this.hour = header.hour;
        this.reader = header.reader;
        this.said = header.said;
        this.screen = header.screen;
    }

    // invariant: a person reads the header in the accent, the hour on this Mac's clock, then one empty line; a pipe
    // reads its one plain line.
    working(machine: string, since: Date): void {
        const drawn = (this.said['working-on']?.says ?? '')
            .replaceAll('{machine}', machine)
            .replaceAll('{at}', this.hour(since));
        const plain = (this.said['working-on-plain']?.says ?? '').replaceAll('{machine}', machine);
        this.told(`${accent}${drawn}${reset}\n\n`, `${plain}\n`);
    }

    // invariant: a machine kept without being checked is said in one line, in the accent for a person, plain for a pipe.
    unchecked(machine: string): void {
        this.line((this.said['use-unchecked']?.says ?? '').replaceAll('{machine}', machine));
    }

    // invariant: a terminal brought back to This Mac with no name is told so in one line, and that it keeps no machine.
    unnamed(): void {
        this.line(this.said['use-unnamed']?.says ?? '');
    }

    // invariant: the editor is said in one line before it opens, in the accent for a person, plain for a pipe: the path
    // its name was found at, the one that is gone, or the file to name one in; one chosen before says nothing.
    editing({ editor, found, gone, unset }: Opening): void {
        const opens = [editor].flat().join(' ');
        const says = (id: string): string =>
            (this.said[id]?.says ?? '')
                .replaceAll('{editor}', opens)
                .replaceAll('{file}', unset ?? '')
                .replaceAll('{found}', found ?? '')
                .replaceAll('{gone}', gone ?? '');
        if (gone !== undefined) {
            this.line(says('editor-gone'));
        } else if (found !== undefined) {
            this.line(says('editor-found'));
        } else if (unset !== undefined) {
            this.line(says('editor-default'));
        }
    }

    // invariant: a file the editor left empty, or changed before it failed, is said in one line; any other says nothing.
    saved(file: string, { emptied, failed }: { emptied: boolean; failed: boolean }): void {
        const id = emptied ? 'editor-emptied' : 'editor-failed';
        if (emptied || failed) {
            this.line((this.said[id]?.says ?? '').replaceAll('{file}', file));
        }
    }

    // invariant: a program the folder names is said in one line not to be read there, with the file that may name one.
    strayed(key: string): void {
        this.line(formerly(key));
    }

    // invariant: the rename is said in one line before the header, in the accent for a person, plain for a pipe.
    renamed(before: string, machine: string): void {
        this.line(
            (this.said['use-renamed']?.says ?? '')
                .replaceAll('{before}', before)
                .replaceAll('{machine}', machine),
        );
    }

    // invariant: a step begun by a call that lasts is said in one line, after the hour it began at.
    step(name: string, began: Date): void {
        this.line(`${this.hour(began)} ${name}`);
    }

    // invariant: the page a person opens is said in one line, with the code to give it when it takes one.
    shown(address: string, code: string): void {
        this.line(code === '' ? `open ${address}` : `open ${address} and enter the code ${code}`);
    }

    private line(said: string): void {
        this.told(`${accent}${said}${reset}\n`, `${said}\n`);
    }

    private told(drawn: string, plain: string): void {
        if (this.reader === person) {
            this.err.write(drawn);
            return;
        }
        this.err.write(plain);
        this.screen?.write(drawn);
    }
}
