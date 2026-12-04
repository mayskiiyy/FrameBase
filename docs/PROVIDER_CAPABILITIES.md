# Provider Capability Matrix

Legend: `Native` = supported by upstream query, `Post` = filtered after fetch, `Unsupported` = returns explicit unsupported status.

| Capability / Filter | Framebase | Openverse | Wikimedia | NASA | Art Institute | The Met | Smithsonian | Cleveland | Unsplash (Locked) |
|---|---|---|---|---|---|---|---|---|---|
| Text Search | Native | Native | Native | Native | Native | Native (v1.1) | Native | Native | Native |
| Pagination | Cursor | Page | Offset/Continue | Page | Offset/Page | Offset/Limit | Start/Rows | Skip/Limit | Page |
| Media Types | Photo | Photo, Illus, Vector | Photo, SVG, GIF | Photo | Photo (Art) | Photo (Art) | Photo | Photo (Art) | Photo |
| Orientation Filter | Native | Native | Post | Unsupported | Post | Unsupported | Unsupported | Unsupported | Native |
| Color Filter | Native | Unsupported | Unsupported | Unsupported | Native (color) | Unsupported | Unsupported | Unsupported | Native |
| License Filter | Native | Native | Post | Fixed Policy | Public Domain | Public Domain | CC0 Checked | CC0 Checked | Unsplash License |
| Format Filter | Native | Native | Native (mime) | Post | IIIF Variants | Post | Post | Post | Dynamic URL |
| Direct URL Display | Local Media | Yes | Yes | Yes (HTTPS) | Yes (IIIF) | Yes | Yes | Yes | Yes (Direct) |
| Author Profile | Native | Reference | Reference | Reference | Reference | Reference | Reference | Reference | Reference |
| Visual Search | Local Vector | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported | Unsupported | Native (Consent) | Unsupported |
| Similar Assets | Native (Tags/FTS) | Native (`/related`) | Post | Post | Post | Post | Post | Post | Unsupported |
| Rate Limit (Anon) | Internal | 100/m, 1000/d | Polite + Retry-After | 1000/hr (demo) | 60/min | ~80 req/s | Key required | Polite | 50/hr (Demo) |
| Default Weight | 15 | 25 | 20 | 8 | 8 | 8 | 6 | 5 | 20 (post-approval) |
