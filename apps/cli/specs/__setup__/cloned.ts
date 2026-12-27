// invariant: in a ground that holds `own-clones` each clone it names, a line `<folder> <address> <commits>...`, is made
// by the git of the computer, once, before the first run of the story: the commits of each file named, written as `git
// fast-import` reads them, its work tree at the last of them, and that address as its origin, which nothing reaches.
// The authors and the hours are those of the files, so each commit has one hash on every computer. No file of a clone
// can be kept in a ground: git refuses to keep a `.git`.
export const CLONED = `if [ -e own-clones ]; then
    while read -r clone address commits; do
        [ -e "$clone" ] && continue
        (
            GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
            export GIT_CONFIG_GLOBAL GIT_CONFIG_NOSYSTEM
            umask 022
            /usr/bin/git init --quiet --initial-branch main "$clone" || exit 1
            for one in $commits; do
                /usr/bin/git -C "$clone" fast-import --quiet < "$one" || exit 1
            done
            /usr/bin/git -C "$clone" reset --quiet --hard main || exit 1
            /usr/bin/git -C "$clone" remote add origin "$address"
        ) || unlaid "the clone $clone was not made"
    done < own-clones
fi
`;
