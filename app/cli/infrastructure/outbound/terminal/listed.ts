import commands from '../../../commands.yaml';
import messages from '../../../messages.yaml';
import bash from './completion/bash.txt';
import fish from './completion/fish.txt';
import zsh from './completion/zsh.txt';

// invariant: the lists of the command line as values: its messages and its commands, read from their YAML, and the
// template of each shell's script by the name of the shell. They are files of the face, imported as the values they
// are, so the program is built with them and reads no file to find them; nothing of them is copied into the code, so
// the oracle and the port read the same lists.
export type Listed = {
    readonly commands: unknown;
    readonly messages: unknown;
    readonly scripts: Readonly<Record<string, string>>;
};

export function listed(): Listed {
    return { commands, messages, scripts: { bash, fish, zsh } };
}
