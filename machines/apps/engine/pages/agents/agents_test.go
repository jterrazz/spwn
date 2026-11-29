package agents

import (
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/agents"
	"github.com/jterrazz/studio-station/apps/engine/page"
)

func TestAFolderNoCommandReachesIsARowThatSaysSo(t *testing.T) {
	neo := agents.Blank("neo")
	p := List([]agents.Agent{{Name: "a:b"}, {Name: `a\b`}, neo}, page.Context{})
	rows := map[string]page.Row{}
	for _, it := range p.Sections[0].Items {
		rows[it.Row.ID] = *it.Row
	}
	if len(rows) != 3 || rows["neo"].Mark != page.OK || rows["neo"].Detail.Text != neo.Description {
		t.Errorf("rows = %+v; want neo as it is, and the two folders", rows)
	}
	for _, name := range []string{"a:b", `a\b`} {
		r := rows[name]
		if r.Mark != page.Attention || r.Label != name || !strings.Contains(r.Detail.Text, "by hand") || len(r.Cells) != 2 {
			t.Errorf("the row of %q = %+v; want it marked for attention, saying it is removed by hand", name, r)
		}
	}
}
