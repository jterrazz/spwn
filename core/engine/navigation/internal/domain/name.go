package domain

import (
	"strings"

	"spwn.sh/core/kernel/page"
)

// value: the first page of the space every machine is listed in, where the tree of a machine goes back to.
const First = page.Machines + "/overview"

// invariant: a page is named once, here: `machine/<machine>/<id>`, under the place of its machine. The tree writes the
// name, the read of a page takes it apart, and a face holds it as it was given and never forms one.
func Named(machine, id string) string {
	return page.MachinePlace(machine) + "/" + id
}

// invariant: a page read over every machine is named once, here: `<space>/<id>`, in the tree of its space beside the
// machines, never under one of them.
func Fleet(space, id string) string {
	return space + "/" + id
}

// value: the space and the id the name of a page of every machine holds; false for any other name.
func FleetParsed(name string) (space, id string, known bool) {
	parts := strings.Split(name, "/")
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return "", "", false
	}
	return parts[0], parts[1], true
}

// value: the machine and the id a name of a page holds; false for a name this build did not write.
func Parsed(name string) (machine, id string, known bool) {
	parts := strings.Split(name, "/")
	if len(parts) != 3 || parts[0] != page.Machines || parts[1] == "" || parts[2] == "" {
		return "", "", false
	}
	return parts[1], parts[2], true
}
