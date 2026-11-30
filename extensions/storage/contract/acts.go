package contract

import (
	"slices"
	"strings"
)

// value: what a plugin keeps in a home that an erase takes back to nothing: its folders, by their path from the home.
type Kept struct {
	Plugin  string
	Folders []string
}

// invariant: an erase takes only the folders of this table, which names none of the released Spwn's and none of the
// roots the system gives a program: rules K-05 and M-05 refuse a file of this tree that names one, so nothing typed
// reaches them.
var Keeps = []Kept{
	{Plugin: "bun", Folders: []string{".bun/install/cache"}},
	{Plugin: "npm", Folders: []string{".npm"}},
	{Plugin: "xcode", Folders: []string{"Library/Developer/Xcode/DerivedData"}},
}

// value: a folder a plugin's tool kept in the home before it was told to keep it elsewhere, and the command that has
// the tool say, as a whole path, where it keeps it now.
type Left struct {
	Plugin string
	Folder string
	Asks   []string
}

// invariant: a move takes only the folder of this table, and moves it to where the tool says it keeps it now: the
// place is the tool's answer, read below the home, so no file of this tree names a place of the roots the system gives
// a program (rules K-05 and M-05), and a tool that keeps it where it is has nothing to move.
var Leaves = []Left{
	{Plugin: "npm", Folder: ".npm", Asks: []string{"npm", "config", "get", "cache"}},
}

// value: what a plugin's erase takes, as a person reads it before typing its name again.
func Listed(plugin string) string {
	i := slices.IndexFunc(Keeps, func(k Kept) bool { return k.Plugin == plugin })
	if i < 0 {
		return "nothing it is known to keep"
	}
	return strings.Join(Keeps[i].Folders, ", ")
}

// value: what a plugin's move takes, as a person reads it before typing its name again.
func Moving(plugin string) string {
	i := slices.IndexFunc(Leaves, func(l Left) bool { return l.Plugin == plugin })
	if i < 0 {
		return "nothing it is known to leave"
	}
	return Leaves[i].Folder + ", to where " + plugin + " says it keeps it now"
}
