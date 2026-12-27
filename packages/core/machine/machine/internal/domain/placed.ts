// value: the path of a machine as the scripts read it: one that is not absolute from the user's home.
export const placed = `p=$1
case $p in "."|"") p=$HOME ;; "./"*) p=$HOME/\${p#./} ;; /*) ;; *) p=$HOME/$p ;; esac
`;
