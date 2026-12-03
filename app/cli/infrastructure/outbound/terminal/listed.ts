import commands from '../../../commands.yaml';
import messages from '../../../messages.yaml';
import { bash, fish, zsh } from './scripts.generated.ts';

// invariant: the lists of the command line as values: its messages and its commands, read from their YAML, and the
// template of each shell's script by the name of the shell. They are files of the face, imported as values, so the
// program is built with them and reads no file to find them. The templates keep the names the Go oracle embeds, which
// no import may take, so `make generate` writes them into `scripts.generated.ts`, held to their files byte for byte by
// a test; the oracle and the port read the same lists.
export type Listed = {
    readonly commands: unknown;
    readonly messages: unknown;
    readonly scripts: Readonly<Record<string, string>>;
};

export function listed(): Listed {
    return { commands, messages, scripts: { bash, fish, zsh } };
}
