package contract_test

import (
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/machines/contract"
)

// invariant: the rule a user another Mac names is held to before it is kept
// is the rule a block is refused by when it is written: one validator.
func TestAUserIsHeldToOneRuleAtTheDoorAndAtTheBlock(t *testing.T) {
	for _, user := range []string{"-oProxyCommand=x", "a b", "a\nb", "a;b", `a"b`, "$(x)"} {
		if contract.NotAWord(user) == "" {
			t.Errorf("NotAWord(%q) lets it in; want it refused at the door", user)
		}
		if contract.Unwritable(contract.MachineBlock{Name: "vm", User: user}) == "" {
			t.Errorf("Unwritable lets the user %q be written", user)
		}
	}
	for _, user := range []string{"", "admin", "jterrazz.agent", "a_b-c"} {
		if why := contract.NotAWord(user); why != "" {
			t.Errorf("NotAWord(%q) = %q; want it kept", user, why)
		}
	}
}
