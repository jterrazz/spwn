package skeleton

import (
	"fmt"
	"io/fs"
	"path"
	"regexp"
)

var ruleS07 = Rule{ID: "S-07", Name: "the proof of lockdown is the hypervisor's", Protects: "a guest that is not locked down never runs on the network: the proof is given by the brick that starts a machine, and the document of an image never claims it", Check: Tree.lockdown}

var claimsLockdown = regexp.MustCompile(`(?m)^lockdown\s*:`)

func (t Tree) lockdown() []string {
	var v []string
	for _, zonePath := range t.zonePaths() {
		for _, file := range t.files(zonePath+"/images", func(name string) bool { return path.Ext(name) == ".yaml" }) {
			if raw, _ := fs.ReadFile(t.FS, file); claimsLockdown.Match(raw) {
				v = append(v, fmt.Sprintf("%s: says `lockdown`: the proof of lockdown is the hypervisor's, and the document of an image never claims it", file))
			}
		}
	}
	return v
}
