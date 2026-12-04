package platform

import (
	"net"
	"time"
)

func netDialer() net.Dialer {
	return net.Dialer{
		Timeout: 2 * time.Second,
	}
}
