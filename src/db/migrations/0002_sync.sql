CREATE TABLE sync_meta (
 entity TEXT NOT NULL, record_id TEXT NOT NULL, base_revision INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(entity, record_id)
);
--> statement-breakpoint
CREATE TABLE sync_conflicts (
 id TEXT PRIMARY KEY NOT NULL, entity TEXT NOT NULL, record_id TEXT NOT NULL,
 local_data TEXT NOT NULL, remote_data TEXT NOT NULL, remote_revision INTEGER NOT NULL,
 created_at TEXT NOT NULL, resolved_at TEXT
);
--> statement-breakpoint
CREATE UNIQUE INDEX sync_conflict_active ON sync_conflicts(entity,record_id) WHERE resolved_at IS NULL;

