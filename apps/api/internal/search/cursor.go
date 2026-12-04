package search

import (
	"encoding/base64"
	"encoding/json"
)

type CursorState struct {
	Providers map[string]string `json:"p"`
}

func EncodeCursor(state CursorState) string {
	if len(state.Providers) == 0 {
		return ""
	}
	raw, err := json.Marshal(state)
	if err != nil {
		return ""
	}
	return base64.RawURLEncoding.EncodeToString(raw)
}

func DecodeCursor(encoded string) CursorState {
	if encoded == "" {
		return CursorState{Providers: map[string]string{}}
	}
	raw, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		return CursorState{Providers: map[string]string{}}
	}
	var state CursorState
	if err := json.Unmarshal(raw, &state); err != nil || state.Providers == nil {
		return CursorState{Providers: map[string]string{}}
	}
	return state
}
