import type { Input } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Editor, Seat } from '../../../application/gateway/terminal.ts';

// value: a person at the terminal, or none: the answer they type, every input they were asked, and every file they
// were handed to edit or every program they ran, which ends with the status given, and every sentence they were told.
export class Person implements Seat {
    readonly asked: string[] = [];
    readonly ran: string[] = [];
    readonly told: string[] = [];
    readonly answer: string;
    readonly exits: number;
    readonly present: boolean;

    constructor(person: {
        readonly answer?: string;
        readonly exits?: number;
        readonly here?: boolean;
    }) {
        this.answer = person.answer ?? '';
        this.exits = person.exits ?? 0;
        this.present = person.here ?? false;
    }

    here(): boolean {
        return this.present;
    }

    async ask(_context: Context, input: Pick<Input, 'help' | 'name'>, about = ''): Promise<string> {
        const said = about === '' ? '' : `${about}, `;
        this.asked.push(`${said}${input.name}: ${input.help}`);
        return await Promise.resolve(this.answer);
    }

    async edit(_context: Context, editor: Editor, file: string): Promise<number> {
        this.ran.push([editor, file].flat().join(' '));
        return await Promise.resolve(this.exits);
    }

    async session(_context: Context, program: string, args: readonly string[]): Promise<number> {
        this.ran.push(`${program} ${args.join('|')}`);
        return await Promise.resolve(this.exits);
    }

    tell(sentence: string): void {
        this.told.push(sentence);
    }
}
