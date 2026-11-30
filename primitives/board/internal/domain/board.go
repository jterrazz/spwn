package domain

import (
	"strings"

	"spwn.sh/primitives/board/contract"
)

type Channel string

// invariant: a channel's name is safe as a file name on every system.
func NamedChannel(name string) (Channel, error) {
	if len(name) < 1 || len(name) > 63 || name[0] == '-' {
		return "", contract.BadChannel.Of(name)
	}
	for _, letter := range name {
		lowercase, digit := letter >= 'a' && letter <= 'z', letter >= '0' && letter <= '9'
		if !lowercase && !digit && letter != '-' {
			return "", contract.BadChannel.Of(name)
		}
	}
	return Channel(name), nil
}

func Text(raw string) (string, error) {
	text := strings.TrimSpace(raw)
	if text == "" {
		return "", contract.EmptyText.Of("")
	}
	return text, nil
}

// invariant: a message's number is its place in its channel, from 1.
func Numbered(texts []string) []contract.Message {
	messages := make([]contract.Message, len(texts))
	for i, text := range texts {
		messages[i] = contract.Message{Number: i + 1, Text: text}
	}
	return messages
}
