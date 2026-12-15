// value: the channels a program is built as: `release`, the Spwn the owner installs, and `next`, the channel the work
// goes on in beside it. Each owns a space of its own on a Mac, named by three words: the name of its app; its leaf,
// which names its folders in a home and its command; and its id, which names its bundle, its service in the keychain
// and its signatures. Every other name a program owns is drawn from these (`place.ts`), and no two channels share one.
export type Names = { readonly app: string; readonly id: string; readonly leaf: string };

export type Channel = 'next' | 'release';

export const channels: Readonly<Record<Channel, Names>> = {
    next: { app: 'Spwn Next', id: 'sh.spwn.next', leaf: 'spwn-next' },
    release: { app: 'Spwn', id: 'sh.spwn.app', leaf: 'spwn' },
};

// value: the word a build bakes in, `bun build --define SPWN_CHANNEL:'"release"'`; a run from the sources has none.
declare const SPWN_CHANNEL: string | undefined;

// invariant: a program runs as the channel its build baked in, and a run from the sources, which no build baked, as
// `next`, so no test and no run of the sources reaches the release's space unless Bun is handed the define itself, as
// a `bunfig.toml` around the run or a proof that asks for the release can; a word that names no channel is refused
// before anything runs.
export function channelOf(word: string | undefined): Channel {
    if (word === undefined) {
        return 'next';
    }
    if (word === 'next' || word === 'release') {
        return word;
    }
    throw new Error(
        `the program was built as the channel ${JSON.stringify(word)}, which is neither release nor next`,
    );
}

// value: the commit a build was made from and the day of that commit, `bun build --define SPWN_BUILD:'"<sha> <day>"'`;
// a run from the sources has none, and says nothing of it.
declare const SPWN_BUILD: string | undefined;

// invariant: the build a program says is the words baked in without the blanks around them: a tree with no git bakes
// blanks alone, and says nothing of its build, as a run from the sources does.
export function buildOf(word: string | undefined): string {
    return word === undefined ? '' : word.trim();
}

export const build: string = buildOf(typeof SPWN_BUILD === 'string' ? SPWN_BUILD : undefined);

export const baked: Channel = channelOf(
    typeof SPWN_CHANNEL === 'string' ? SPWN_CHANNEL : undefined,
);
