// invariant: in a ground that holds `own-folders` each folder it names can be written by its owner alone, as a folder of
// a Mac is: a ground copied under a looser mask would hold folders the product refuses to open.
export const OWNED = `if [ -e own-folders ]; then
    while read -r folder; do
        chmod -R go-w "$folder"
    done < own-folders
fi
`;
