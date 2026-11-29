package feeds

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/machines"
)

func TestAPageOfANameIsThatMachinesAndNeverAMacNamedAsItsEnd(t *testing.T) {
	// invariant: the Accounts and the Needs page of a name list the machine
	// machines.Find gives: a VM `mini` of This Mac beside the Mac
	// `sam-mac-mini` is the VM, never that Mac by the end of its name; the
	// Mac answers to its whole name and its short one; and one name on two
	// Macs is This Mac's bare and the other Mac's by its address.
	vms := func(names ...string) []machines.VM {
		out := make([]machines.VM, len(names))
		for i, n := range names {
			out[i] = machines.VM{Name: n}
		}
		return out
	}
	all := machines.AllMachines{Macs: []machines.MacView{
		{Name: "sam-mac-mini", User: "sam", Reachable: true, VMs: vms("web")},
		{Name: "macbook", User: "sam", ThisMac: true, Reachable: true, VMs: vms("mini", "web")},
	}}
	for subject, want := range map[string][3]string{
		"mini":             {"macbook", "mini", "mini"},
		"web":              {"macbook", "web", "web"},
		"web.sam-mac-mini": {"sam-mac-mini", "web", "web"},
		"sam-mac-mini":     {"sam-mac-mini", "", "sam-mac-mini"},
		"mac-mini":         {"sam-mac-mini", "", "sam-mac-mini"},
	} {
		of := accountsOf(all, subject)
		if of.Mac != want[0] || of.VM != want[1] {
			t.Errorf("the accounts of %q are %q's %q; want %q's %q", subject, of.Mac, of.VM, want[0], want[1])
		}
		if got := needsOf(all, subject); got != want[2] {
			t.Errorf("the needs of %q are %q's; want %q's", subject, got, want[2])
		}
	}
}
