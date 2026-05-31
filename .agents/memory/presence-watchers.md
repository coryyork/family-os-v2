---
name: Presence entity viewers — viewers vs watchers
description: How live "who's viewing" presence reaches list pages vs detail pages over the /ws socket.
---

# Entity viewer presence: two delivery paths

The `/ws` presence socket tracks per-entity viewers in
`server/websocket-broadcaster.ts`. There are TWO distinct roles:

- **Viewer** (`start_viewing`/`stop_viewing`): a detail page registers the user
  as actively viewing one entity. The server only ever pushed `entity_viewers`
  to *other viewers of that same entity*.
- **Watcher** (`watch_entities`): a list page subscribes to viewer counts for
  many entities WITHOUT becoming a viewer. Added because list pages otherwise
  receive nothing — they aren't viewers of any row.

**Why:** A list page must show indicators for rows it isn't "viewing", so a
read-only subscription was needed alongside the existing viewer broadcast.

**How to apply:** To add presence to a new list, call `usePresence({
watchingEntities })` and render `<EntityViewers viewers={map.get(`${type}:${id}`)} />`.
The hook exposes `entityViewersMap` keyed by `${type}:${id}`, self-excluded.
On the server, `broadcastEntityViewers` must deliver to viewers AND watchers and
must emit empty lists (so cleared rows update). Watcher cleanup runs in
`removeConnection` via `unwatchAll`. Each `usePresence` call opens its own WS.
