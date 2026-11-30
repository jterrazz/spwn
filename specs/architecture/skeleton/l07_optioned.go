package skeleton

import (
	"fmt"
	"slices"
)

var ruleL07 = Rule{ID: "L-07", Name: "an option is offered by a mark of its call", Protects: "no command declares `--plan`, `--yes`, `--confirm`, `--all-machines` or `--watch`: the call says it changes something, asks, fans out or watches, and the marks are held to one another", Check: Tree.optioned}

// invariant: an option is offered by a mark of its call, and a mark is checked against the others: a mark names a
// call the brick declares, what asks before it runs changes something, a watch changes nothing, and what answers for
// every machine is reached from a paired Mac too.
func (t Tree) optioned() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.Extension != nil {
			continue
		}
		declaration := brickPath + "/" + brick.Declaration()
		p := brick.Publishes
		all := slices.Concat(p.Calls, p.Owed)
		for _, mark := range []struct {
			does  string
			calls []string
		}{
			{"asks before it runs", p.Confirms}, {"asks a name typed", p.Names}, {"answers for every machine", p.Fans},
			{"answers again at each change", p.Watches}, {"needs a person at a terminal", p.Terminal},
		} {
			for _, name := range mark.calls {
				if !slices.Contains(all, name) {
					v = append(v, fmt.Sprintf("%s: says %s %s, and does not declare it", declaration, name, mark.does))
				}
			}
		}
		asking := slices.Concat(p.Confirms, p.Names)
		slices.Sort(asking)
		for _, name := range slices.Compact(asking) {
			if !slices.Contains(p.Plans, name) {
				v = append(v, fmt.Sprintf("%s: %s asks before it runs and is not under `plans`: what asks changes something", declaration, name))
			}
		}
		for _, name := range p.Watches {
			if slices.Contains(p.Plans, name) {
				v = append(v, fmt.Sprintf("%s: %s answers again at each change and is under `plans`: a watch changes nothing", declaration, name))
			}
		}
		for _, name := range p.Fans {
			if !slices.Contains(p.Far, name) {
				v = append(v, fmt.Sprintf("%s: %s answers for every machine and is not under `far`: every machine is the ones of the paired Macs too", declaration, name))
			}
		}
	}
	return v
}
