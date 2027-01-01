// value: the path of a machine as the scripts read it: one that is not absolute from the user's home.
export const placed = `p=$1
case $p in "."|"") p=$HOME ;; "./"*) p=$HOME/\${p#./} ;; /*) ;; *) p=$HOME/$p ;; esac
`;

// value: `unseen`, which ends the script with the words of a path that may not be opened when the nearest folder above
// the path that can be seen lets nobody in: what is below it cannot be told from nothing.
export const unseen = `unseen() {
  u=$(dirname -- "$1"); while [ ! -d "$u" ]; do u=$(dirname -- "$u"); done
  [ -x "$u" ] || { echo "$u: Permission denied" >&2; exit 1; }
}
`;
