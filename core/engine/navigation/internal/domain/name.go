package domain

import "strings"

// value: the space every machine is listed in, and the first page of it, where the tree of a machine goes back to.
const (
	Machines = "machine"
	First    = Machines + "/overview"
)

// value: the name of a machine as a place of the tree: the page its entry opens.
func Place(machine string) string {
	return Machines + "/" + machine
}

// invariant: a page is named once, here: `machine/<machine>/<id>`. The tree writes the name, the read of a page takes
// it apart, and a face holds it as it was given and never forms one.
func Named(machine, id string) string {
	return Place(machine) + "/" + id
}

// value: the machine and the id a name of a page holds; false for a name this build did not write.
func Parsed(name string) (machine, id string, known bool) {
	parts := strings.Split(name, "/")
	if len(parts) != 3 || parts[0] != Machines || parts[1] == "" || parts[2] == "" {
		return "", "", false
	}
	return parts[1], parts[2], true
}
