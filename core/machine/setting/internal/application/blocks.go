package application

import (
	"context"
	"errors"
	"path"
	"strings"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/machine/setting/contract"
	"spwn.sh/core/machine/setting/internal/domain"
	"spwn.sh/core/plugin"
)

// value: the bound of a file of the home a block is written in.
const most = 1 << 20

// value: one file a block changes: what was read of it, and what it holds once the block is in or out.
type change struct {
	block   plugin.Block
	was, is string
	seen    system.Seen
	there   bool
	outcome domain.Outcome
	wrote   bool
}

// invariant: the blocks of a value land all or none. Every file is read and judged before the first write: a block
// that is damaged, the owner's, or one he took out since Spwn wrote it, refuses the whole value and nothing is written. The writes then go one by one
// through the door, a file made taking the mode its block says and its folder made closed to others; a write that
// fails puts back each file written before it.
func (s Settings) keep(ctx context.Context, home system.Files, effect plugin.Effect, value string, held bool, last string) ([]string, func(), error) {
	did, changes, err := s.land(ctx, home, effect, value, held, last)
	return did, func() { undo(ctx, home, changes) }, err
}

func (s Settings) land(ctx context.Context, home system.Files, effect plugin.Effect, value string, held bool, last string) ([]string, []change, error) {
	blocks, err := effect.Blocks(value)
	if err != nil {
		return nil, nil, contract.BadValue.Because(effect.Name+"="+value, err)
	}
	wrote := map[string][]string{}
	if held {
		if before, err := effect.Blocks(last); err == nil {
			for _, block := range before {
				wrote[block.File] = block.Lines
			}
		}
	}
	changes := make([]change, 0, len(blocks))
	for _, block := range blocks {
		if err := block.Sound(); err != nil {
			return nil, nil, contract.NotApplied.Because(effect.Name, err)
		}
		c, err := read(ctx, home, block)
		if err != nil {
			return nil, nil, contract.NotApplied.Because(effect.Name+": "+block.File, err)
		}
		previous, had := wrote[block.File]
		c.is, c.outcome, err = domain.Put(c.was, mark(effect, block), lines(block.Lines), lines(previous), had)
		switch {
		case err != nil:
			return nil, nil, contract.Damaged.Because(effect.Name+": "+block.File, err)
		case c.outcome == domain.Owners:
			return nil, nil, contract.OwnersBlock.Of(effect.Name + ": " + block.File)
		case c.outcome == domain.Deleted:
			return nil, nil, contract.DeletedBlock.Of(effect.Name + ": " + block.File)
		}
		changes = append(changes, c)
	}
	var did []string
	for i := range changes {
		c := &changes[i]
		if c.outcome == domain.Already {
			did = append(did, "the block of "+c.block.File+" is already as Spwn writes it")
			continue
		}
		if err := write(ctx, home, c); err != nil {
			undo(ctx, home, changes[:i])
			return nil, nil, contract.NotApplied.Because(effect.Name+": "+c.block.File, err)
		}
		did = append(did, "write the block of "+c.block.File)
	}
	return did, changes, nil
}

// invariant: the taking back removes from each file the block the value wrote, when it still holds what Spwn wrote;
// a block the owner edited or deleted is left and said. Every file is read and judged before the first write.
func (s Settings) takeBack(ctx context.Context, home system.Files, effect plugin.Effect, value string) ([]string, error) {
	blocks, err := effect.Blocks(value)
	if err != nil {
		return nil, contract.NotApplied.Because(effect.Name, err)
	}
	changes := make([]change, 0, len(blocks))
	for _, block := range blocks {
		c, err := read(ctx, home, block)
		if err != nil {
			return nil, contract.NotApplied.Because(effect.Name+": "+block.File, err)
		}
		c.is, c.outcome, err = domain.Take(c.was, mark(effect, block), lines(block.Lines))
		if err != nil {
			return nil, contract.Damaged.Because(effect.Name+": "+block.File, err)
		}
		changes = append(changes, c)
	}
	var did []string
	for i := range changes {
		c := &changes[i]
		switch c.outcome {
		case domain.Owners:
			did = append(did, "leave the block of "+c.block.File+", which the owner edited")
			continue
		case domain.Absent:
			did = append(did, "find no block in "+c.block.File)
			continue
		}
		if err := write(ctx, home, c); err != nil {
			undo(ctx, home, changes[:i])
			return nil, contract.NotApplied.Because(effect.Name+": "+c.block.File, err)
		}
		did = append(did, "take the block of "+c.block.File+" back")
	}
	return did, nil
}

func mark(effect plugin.Effect, block plugin.Block) domain.Mark {
	return domain.Mark{Space: "setting", Name: effect.Name, Comment: block.Comment}
}

func lines(given []string) string {
	if len(given) == 0 {
		return ""
	}
	return strings.Join(given, "\n") + "\n"
}

func read(ctx context.Context, home system.Files, block plugin.Block) (change, error) {
	c := change{block: block}
	got, err := home.Read(ctx, block.File, most)
	if absent(err) {
		return c, nil
	}
	if err != nil {
		return c, err
	}
	c.was, c.seen, c.there = string(got.Bytes), got.Seen, true
	return c, nil
}

func write(ctx context.Context, home system.Files, c *change) error {
	if folder := path.Dir(c.block.File); folder != "." && !c.there {
		if err := home.Make(ctx, folder); err != nil {
			return err
		}
	}
	if err := home.Write(ctx, c.block.File, []byte(c.is), system.Permissions(c.block.Mode), c.seen); err != nil {
		return err
	}
	c.wrote = true
	return nil
}

// invariant: a file written before a failure is put back as it was read, held against what is there now; a file the
// write made is removed. What cannot be put back is left, and the failure that stopped the value is the one said.
func undo(ctx context.Context, home system.Files, done []change) {
	for _, c := range done {
		if !c.wrote {
			continue
		}
		now, err := home.Read(ctx, c.block.File, most)
		if err != nil {
			continue
		}
		if !c.there {
			_ = home.Remove(ctx, c.block.File, now.Seen)
			continue
		}
		_ = home.Write(ctx, c.block.File, []byte(c.was), system.Permissions(c.block.Mode), now.Seen)
	}
}

// value: whether the door said the name is not there, the file or a folder on its way.
func absent(err error) bool {
	var refused *failure.Error
	return errors.As(err, &refused) && (refused.Mode.Code == system.NoFile.Code || refused.Mode.Code == system.NoFolder.Code)
}
