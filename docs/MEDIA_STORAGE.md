# Media Storage & Processing Policy

## Directory Layout
```
data/
  sqlite/
  media/
    quarantine/
    originals/
    variants/
    avatars/
    temporary/
  backups/
```

## Rules
- System-generated UUID paths only; never trust user filenames on disk.
- Initial native upload formats: `JPEG`, `PNG`, `WebP`.
- Safe re-encoding produces a clean master in `originals/` and variants up to `320px`, `640px`, `1280px`, `1920px`, and `Full` without upscaling.
- Original raw uploaded bytes in `quarantine/` are removed once the sanitized master is generated.
- Default quotas: max file `20 MB`, max resolution `40 MP`, max batch `10` files, user quota `250 MB`, global media cap `2 GB`, processing concurrency `1-2`.
- Protected media (drafts, pending, rejected, hidden) served only after ownership/moderator verification (via `X-Accel-Redirect` or authorized Go handler).
