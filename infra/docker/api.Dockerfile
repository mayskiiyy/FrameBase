FROM golang:1.26-alpine AS builder
WORKDIR /src
COPY apps/api/go.mod apps/api/go.sum ./
RUN go mod download
COPY apps/api/ ./
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server && \
    CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/admin ./cmd/admin

FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata && \
    adduser -D -u 10001 framebase && \
    mkdir -p /app/data/sqlite /app/data/media/quarantine /app/data/media/originals /app/data/media/variants /app/data/media/avatars /app/data/media/temporary && \
    chown -R framebase:framebase /app
WORKDIR /app
COPY --from=builder /out/server /app/server
COPY --from=builder /out/admin /app/admin
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["/app/server"]
