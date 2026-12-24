// value: what a Mac is told whose only Git is Apple's stand-in.
export const noGit =
    'this Mac has no Git that Spwn can use: its own is a stand-in for Apple’s developer tools, which are not installed';

// value: where Homebrew keeps its Git, on Apple silicon then on Intel.
const homebrewGits = '/opt/homebrew/bin/git /usr/local/bin/git';

// invariant: the lines that set `git`, for a script that runs as the person and never as root, whose PATH is folders
// Spwn chose: the system's, and on a Mac without Apple's developer tools, where that one is only a stub which opens
// their install window when it is run, Homebrew's by its full path, or nothing with `stub` set. The stub is told by
// `xcode-select -p`, which opens no window and prints where the tools are, still so once their folder is gone, which is
// why the folder is looked at too; the stub is never run.
export const ownGit = [
    'git=$(command -v git 2>/dev/null || :) stub=',
    'if [ "$git" = /usr/bin/git ] && [ "$(uname -s)" = Darwin ] && ! { tools=$(xcode-select -p 2>/dev/null) && [ -d "$tools" ]; }; then',
    '    git= stub=1',
    `    for one in ${homebrewGits}; do if [ -x "$one" ]; then git=$one stub=; break; fi; done`,
    'fi',
];
