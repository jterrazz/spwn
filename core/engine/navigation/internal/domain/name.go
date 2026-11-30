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

// value: the machine and the id a name of a page holds; false for a name this build did not write.
func Parsed(name string) (machine, id string, known bool) {
	parts := strings.Split(name, "/")
	if len(parts) != 3 || parts[0] != page.Machines || parts[1] == "" || parts[2] == "" {
		return "", "", false
	}
	return parts[1], parts[2], true
}
