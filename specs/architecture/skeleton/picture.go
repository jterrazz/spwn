package skeleton

import (
	"fmt"
	"strings"
)

// value: who may see whom, as a mermaid flowchart drawn from the declarations alone: the zones as bands, the live
// bricks in them, a solid arrow per need and a dashed one per slot filled. Core is one node: every brick needs it.
func Picture(t Tree) string {
	var b strings.Builder
	b.WriteString("flowchart BT\n")
	for _, zonePath := range t.Product.Zones {
		var bricks []string
		for _, brickPath := range t.brickPaths() {
			if brick := t.Bricks[brickPath]; brick.Zone == zonePath && brick.State == "live" && zonePath != "core" {
				bricks = append(bricks, brick.Name)
			}
		}
		if zonePath == "core" {
			bricks = []string{"core"}
		}
		if len(bricks) == 0 {
			continue
		}
		fmt.Fprintf(&b, "    subgraph %s[\"%s\"]\n", strings.ReplaceAll(zonePath, "/", "_")+"_zone", zonePath)
		for _, brick := range bricks {
			fmt.Fprintf(&b, "        %s\n", brick)
		}
		b.WriteString("    end\n\n")
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.State != "live" || brick.Zone == "core" {
			continue
		}
		for _, need := range brick.Needs {
			if target := t.Bricks[need]; target.Zone != "core" && target.State == "live" {
				fmt.Fprintf(&b, "    %s --> %s\n", brick.Name, target.Name)
			}
		}
		for _, fill := range brick.Fills {
			owner, slot, _ := strings.Cut(fill.Slot, ".")
			fmt.Fprintf(&b, "    %s -. \"fills %s: %s\" .-> %s\n", brick.Name, slot, fill.Key, owner)
		}
	}
	for _, zonePath := range t.zonePaths() {
		for _, kind := range t.Zones[zonePath].Kinds {
			for _, brickPath := range t.brickPaths() {
				for _, slot := range t.Bricks[brickPath].Publishes.Slots {
					if slot == kind {
						fmt.Fprintf(&b, "    %s_%s[(\"%s/%s\")] -. \"fills %s: data\" .-> %s\n", zonePath, kind, zonePath, kind, slot, t.Bricks[brickPath].Name)
					}
				}
			}
		}
	}
	return b.String()
}
