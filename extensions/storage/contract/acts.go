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

// value: what a plugin's erase takes, as a person reads it before typing its name again.
func Listed(plugin string) string {
	i := slices.IndexFunc(Keeps, func(k Kept) bool { return k.Plugin == plugin })
	if i < 0 {
		return "nothing it is known to keep"
	}
	return strings.Join(Keeps[i].Folders, ", ")
}
