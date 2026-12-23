// value: the folders a step of Spwn's own finds its programs in, never the ones of the person's PATH: the system's first,
// then the fixed ones of the package managers, for a program the system lacks, as `jq` on most guests. No folder of the
// home is one of them, so a `git` or a `curl` a person keeps there never runs in the system's place.
const folders = [
    '/usr/bin',
    '/bin',
    '/usr/sbin',
    '/sbin',
    '/opt/homebrew/bin',
    '/home/linuxbrew/.linuxbrew/bin',
    '/usr/local/bin',
].join(':');

// value: the first line of a script Spwn writes and runs. A script of a plugin has none: it keeps the person's PATH, and
// so does a script that runs a manager of theirs.
export const ownPath = `PATH=${folders}; export PATH`;

// value: the system's programs a read or a step of Spwn's own opens with: what sets the language of a command, and what
// apt and dpkg answer by.
export const env = '/usr/bin/env';
export const aptGet = '/usr/bin/apt-get';
export const aptMark = '/usr/bin/apt-mark';
export const aptCache = '/usr/bin/apt-cache';
export const dpkgQuery = '/usr/bin/dpkg-query';

// value: the system's curl, which fetches what Spwn reads itself: every Mac holds it there, and Debian installs it there.
export const curl = '/usr/bin/curl';

// value: where Homebrew keeps its Git, on Apple silicon then on Intel.
const homebrewGits = '/opt/homebrew/bin/git /usr/local/bin/git';

// invariant: the lines that set `git`, for a script that runs as the person and never as root, whose folders are Spwn's
// own (`ownPath`): the system's, and on a Mac without Apple's developer tools, where that one is only a stub which opens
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
