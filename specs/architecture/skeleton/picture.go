package skeleton

import (
	"fmt"
	"strings"
)

// value: who may see whom, as a mermaid flowchart drawn from the declarations alone: each zone a band holding its
// living units, and one arrow per zone a zone imports. An arrow that is not drawn is an import that is refused.
func Picture(t Tree) string {
	var b strings.Builder
	b.WriteString("flowchart BT\n")
	band := func(zonePath string) string { return strings.NewReplacer("/", "_", "-", "_").Replace(zonePath) }
	for _, zonePath := range t.Product.Zones {
		fmt.Fprintf(&b, "    subgraph %s[\"%s\"]\n", band(zonePath), zonePath)
		held := 0
		for _, brickPath := range t.brickPaths() {
			if brick := t.Bricks[brickPath]; brick.Zone == zonePath && brick.Status == "living" {
				fmt.Fprintf(&b, "        %s_%s[\"%s\"]\n", band(zonePath), band(brick.Name), brick.Name)
				held++
			}
		}
		if held == 0 {
			fmt.Fprintf(&b, "        %s_itself[\" \"]\n", band(zonePath))
		}
		b.WriteString("    end\n\n")
	}
	for _, zonePath := range t.Product.Zones {
		for _, imported := range t.Zones[zonePath].Imports {
			fmt.Fprintf(&b, "    %s --> %s\n", band(zonePath), band(imported))
		}
		if len(t.Zones[zonePath].Imports) > 0 {
			b.WriteString("\n")
		}
	}
	return b.String()
}
