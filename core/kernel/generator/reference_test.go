package generator_test

import (
	"strings"
	"testing"

	"spwn.sh/core/kernel/configuration"
	"spwn.sh/core/kernel/generator"
)

func TestTheReferenceIsBuiltFromTheSectionsAndShowsNoSecret(t *testing.T) {
	type shape struct {
		Images string `json:"images" default:".spwn/images" help:"where images are kept"`
		Token  string `json:"token" secret:"true" help:"what signs it in"`
	}
	page := generator.Reference("demo", "configuration.yaml", []configuration.Section{configuration.Declare[shape]("depot", "How depot runs.")})
	for _, line := range []string{
		"## depot\n\nHow depot runs.\n\n",
		"- `depot.images` (text, default `.spwn/images`), set by `SPWN_DEPOT_IMAGES`: where images are kept.\n",
		"- `depot.token` (text, a secret, never printed), set by `SPWN_DEPOT_TOKEN`: what signs it in.\n",
		"- `SPWN_DEPOT_IMAGES`\n- `SPWN_DEPOT_TOKEN`\n",
	} {
		if !strings.Contains(page, line) {
			t.Errorf("the page does not say %q:\n%s", line, page)
		}
	}
}
