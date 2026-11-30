package skeleton

import (
	"fmt"
	"io/fs"
	"regexp"
	"strings"
)

var ruleW04 = Rule{ID: "W-04", Name: "an ssh agent is spoken to by the link alone", Protects: "the one agent the program serves holds this Mac's device key and signs a login to a pinned guest alone: only `core/engine/link` imports the code of an ssh agent, and no code names `SSH_AUTH_SOCK`, so nothing relays the owner's own agent or offers another key; the released Spwn's machines, read through the owner's own ssh, are handed his variable by the adapter that reads them, and by nothing else", Check: Tree.agentless}

var (
	agentCode     = regexp.MustCompile(`"golang\.org/x/crypto/ssh/agent"`)
	agentVariable = regexp.MustCompile(`\bSSH_AUTH_SOCK\b`)
)

const (
	agentOwner  = "core/engine/link/"
	releasedOwn = "core/machine/machine/internal/infrastructure/replaced/"
)

func (t Tree) agentless() []string {
	var v []string
	for _, file := range t.zoneFiles(isCode) {
		if t.proof(file) || strings.Contains(file, ".test.") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		if agentCode.Match(raw) && !strings.HasPrefix(file, agentOwner) {
			v = append(v, fmt.Sprintf("%s: imports the code of an ssh agent: only %s speaks to one, and holds the device key alone", file, agentOwner))
		}
		if agentVariable.Match(raw) && !strings.HasPrefix(file, releasedOwn) {
			v = append(v, fmt.Sprintf("%s: names SSH_AUTH_SOCK: the program's own agent never reaches the owner's; only %s hands it to the released Spwn's ssh", file, releasedOwn))
		}
	}
	return v
}
