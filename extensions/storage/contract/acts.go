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

// invariant: a free empties only the folders of this table, by their path from the home, each one named and none
// matched by a pattern: what its tools fetch or build again at their next run.
var Rebuilt = []string{".cache"}

// value: a folder a plugin's tool kept in the home before it was told to keep it elsewhere, and where the tool reads
// where it keeps it now: the file of its settings in the home, and the key that names the place.
type Left struct {
	Plugin   string
	Folder   string
	Settings string
	Key      string
}

// invariant: a move takes only the folder of this table, and moves it to where the tool's settings say it keeps it
// now, read from its file with no program run, so asking leaves the home as it was: the place is the settings' own
// value, read below the home, so no file of this tree names a place of the roots the system gives a program (rules
// K-05 and M-05), and a tool whose settings name no place keeps it where it is and has nothing to move.
var Leaves = []Left{
	{Plugin: "npm", Folder: ".npm", Settings: ".npmrc", Key: "cache"},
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
