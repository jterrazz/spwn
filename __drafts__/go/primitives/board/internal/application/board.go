package application

import (
	"context"
	"errors"

	"spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/board/internal/application/gateway"
	"spwn.sh/primitives/board/internal/domain"
)

// value: the use cases of the board, one method per call of the contract.
type Board struct {
	Messages gateway.Messages
}

func (b Board) Post(ctx context.Context, in contract.PostInput) (contract.Posted, error) {
	channel, err := domain.NamedChannel(in.Channel)
	if err != nil {
		return contract.Posted{}, err
	}
	text, err := domain.Text(in.Text)
	if err != nil {
		return contract.Posted{}, err
	}
	project := folder(in.Project)
	if err := b.Messages.Append(ctx, project, channel, text); err != nil {
		return contract.Posted{}, stored(project, err)
	}
	return contract.Posted{Channel: string(channel), Text: text}, nil
}

// invariant: the messages are the last ones of the channel, oldest first, each with its place in the whole channel.
// While it follows, each message posted after is answered as it comes, once, and no count cuts it; the follow ends,
// with no failure, when it is interrupted.
func (b Board) Read(ctx context.Context, in contract.ReadInput, each func(contract.Thread)) error {
	channel, err := domain.NamedChannel(in.Channel)
	if err != nil {
		return err
	}
	count, err := domain.Lines(in.Lines)
	if err != nil {
		return err
	}
	project := folder(in.Project)
	texts, found, err := b.Messages.Texts(ctx, project, channel)
	if err != nil {
		return stored(project, err)
	}
	if !found {
		return contract.NoChannel.Of(string(channel))
	}
	each(contract.Thread{Channel: string(channel), Messages: domain.Last(domain.Numbered(texts), count)})
	for seen := len(texts); in.Follow != ""; {
		if b.Messages.Changed(ctx, project, channel) != nil {
			return nil
		}
		texts, _, err := b.Messages.Texts(ctx, project, channel)
		if ctx.Err() != nil {
			return nil
		}
		if err != nil {
			return stored(project, err)
		}
		if len(texts) > seen {
			each(contract.Thread{Channel: string(channel), Messages: domain.Numbered(texts)[seen:]})
			seen = len(texts)
		}
	}
	return nil
}

func folder(project string) string {
	if project == "" {
		return "."
	}
	return project
}

func stored(project string, err error) error {
	if errors.Is(err, gateway.ErrNoProject) {
		return contract.NoProject.Of(project)
	}
	return contract.StoreFailed.Because(project, err)
}
