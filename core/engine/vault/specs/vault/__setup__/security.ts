import type { Command, Ran } from '../../../../system/contract/local.ts';
import { Runner } from './runner.adapter.ts';

// value: what `/usr/bin/security` of macOS 26.6.2 said on its errors, attested on `tmp-desktop1-build` in a throwaway
// keychain under a throwaway home, with an empty environment (T1-VAULT's proof): an item it finds none of, and a
// keychain file that is not there, are told alike, by exit 44 and this one sentence.
export const noItem =
    'security: SecKeychainSearchCopyNext: The specified item could not be found in the keychain.\n';

// value: what `security show-keychain-info <path>` answered there, by the state of the file at the path: exit 0 and
// the keychain's settings on its errors when it is a keychain, exit 36 when it is one that is locked, 50 when nothing
// is there, 49 for a file that is no keychain, 181 for a folder.
export type Standing = 'folder' | 'invalid' | 'locked' | 'missing' | 'there';

export function shown(standing: Standing, path: string): Ran {
    const said = `security: SecKeychainCopySettings ${path}: `;
    switch (standing) {
        case 'there': {
            return { errors: `Keychain "${path}" no-timeout\n`, exit: 0, output: '' };
        }
        case 'locked': {
            return { errors: `${said}User interaction is not allowed.\n`, exit: 36, output: '' };
        }
        case 'missing': {
            return {
                errors: `${said}The specified keychain could not be found.\n`,
                exit: 50,
                output: '',
            };
        }
        case 'invalid': {
            return {
                errors: `${said}The specified keychain is not a valid keychain file.\n`,
                exit: 49,
                output: '',
            };
        }
        case 'folder': {
            return { errors: `${said}UNIX[Is a directory]\n`, exit: 181, output: '' };
        }
    }
}

const decoder = new TextDecoder();

const none: Ran = { errors: noItem, exit: 44, output: '' };

function after(words: readonly string[], flag: string): string {
    const at = words.indexOf(flag);
    return at === -1 ? '' : (words[at + 1] ?? '');
}

// value: a `security` of the fake that keeps items by their account, reading the line it is told in its interactive
// mode as the real one reads it, answering what the real one answered of a keychain that is there, locked, or not
// there (a locked one keeps and finds nothing, exit 36, and still deletes), and saying what `says` makes it say
// instead when a proof sets it.
export class SecurityTool {
    readonly items = new Map<string, string>();
    says: ((command: Command) => Ran) | undefined;
    standing: Standing = 'there';

    constructor(says?: (command: Command) => Ran) {
        this.says = says;
    }

    answer(command: Command): Ran {
        if (this.says !== undefined) {
            return this.says(command);
        }
        const args = command.args ?? [];
        if (args.length === 1 && args[0] === '-i') {
            return this.#told(decoder.decode(command.input?.reveal()));
        }
        return this.#asked(args);
    }

    #told(line: string): Ran {
        if (this.standing === 'locked') {
            const path = /"(?<path>[^"]*)"\s*$/u.exec(line)?.groups?.path ?? '';
            return {
                errors: `security: SecKeychainItemCreateFromContent (${path}): User interaction is not allowed.\nadd-generic-password: returned -25308\n`,
                exit: 36,
                output: '',
            };
        }
        if (this.standing !== 'there') {
            const path = /"(?<path>[^"]*)"\s*$/u.exec(line)?.groups?.path ?? '';
            return {
                errors: `security: SecKeychainItemCreateFromContent (${path}): Unable to obtain authorization for this operation.\nadd-generic-password: returned -60008\n`,
                exit: 152,
                output: '',
            };
        }
        const words = line.split(/\s+/u);
        this.items.set(after(words, '-a'), after(words, '-w'));
        return { errors: '', exit: 0, output: '' };
    }

    #asked(args: readonly string[]): Ran {
        if (args[0] === 'show-keychain-info') {
            return shown(this.standing, args.at(-1) ?? '');
        }
        if (this.standing !== 'there' && this.standing !== 'locked') {
            return none;
        }
        if (args[0] === 'find-generic-password') {
            return this.#find(after(args, '-a'));
        }
        if (args[0] === 'delete-generic-password') {
            return this.#delete(after(args, '-a'));
        }
        return { errors: 'security: unknown command\n', exit: 1, output: '' };
    }

    #find(account: string): Ran {
        if (this.standing === 'locked') {
            return { errors: '', exit: 36, output: '' };
        }
        const told = this.items.get(account);
        return told === undefined ? none : { errors: '', exit: 0, output: `${told}\n` };
    }

    #delete(account: string): Ran {
        const [first] = this.items.keys();
        const gone = account === '' ? first : account;
        if (gone === undefined || !this.items.has(gone)) {
            return none;
        }
        this.items.delete(gone);
        return { errors: 'password has been deleted.\n', exit: 0, output: '' };
    }
}

// value: the programs of a Mac whose one program is the fake `security`, at its absolute path.
export function security(tool: SecurityTool): Runner {
    return new Runner({ '/usr/bin/security': (command) => tool.answer(command) });
}
