-- 1.4.0–1.6.2'nin kayıt dosyası şeması, olduğu gibi. Yükseltme testi bununla başlar, bu yüzden değiştirilmez.
CREATE TABLE "projects" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "color" TEXT NOT NULL,
  "icon" TEXT NOT NULL,
  "pos" REAL NOT NULL,
  "note" TEXT CHECK (json_valid("note")),
  "labels" TEXT NOT NULL CHECK (json_valid("labels")),
  "repos" TEXT NOT NULL CHECK (json_valid("repos")),
  "wiki" TEXT,
  "archivedAt" INTEGER,
  "createdAt" INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE "sections" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "projectId" TEXT NOT NULL REFERENCES "projects"(id) DEFERRABLE INITIALLY DEFERRED,
  "title" TEXT NOT NULL,
  "pos" REAL NOT NULL,
  "link" TEXT CHECK (json_valid("link"))
) STRICT, WITHOUT ROWID;
CREATE TABLE "tasks" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "projectId" TEXT REFERENCES "projects"(id) DEFERRABLE INITIALLY DEFERRED,
  "sectionId" TEXT REFERENCES "sections"(id) DEFERRABLE INITIALLY DEFERRED,
  "title" TEXT NOT NULL,
  "week" TEXT,
  "day" TEXT,
  "due" TEXT,
  "doneAt" INTEGER,
  "pos" REAL NOT NULL,
  "memo" TEXT CHECK (json_valid("memo")),
  "steps" TEXT NOT NULL CHECK (json_valid("steps")),
  "link" TEXT CHECK (json_valid("link")),
  "createdAt" INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE "waits" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "projectId" TEXT REFERENCES "projects"(id) DEFERRABLE INITIALLY DEFERRED,
  "title" TEXT NOT NULL,
  "since" INTEGER NOT NULL,
  "doneAt" INTEGER
) STRICT, WITHOUT ROWID;
CREATE TABLE "meetings" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "projectId" TEXT REFERENCES "projects"(id) DEFERRABLE INITIALLY DEFERRED,
  "title" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "start" INTEGER NOT NULL,
  "duration" INTEGER NOT NULL,
  "repeat" TEXT,
  "until" TEXT,
  "skips" TEXT NOT NULL CHECK (json_valid("skips")),
  "place" TEXT,
  "attended" TEXT CHECK (json_valid("attended")),
  "createdAt" INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE "messages" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "projectId" TEXT NOT NULL REFERENCES "projects"(id) DEFERRABLE INITIALLY DEFERRED,
  "text" TEXT NOT NULL,
  "author" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  "ref" TEXT,
  "createdAt" INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE "notes" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "projectId" TEXT REFERENCES "projects"(id) DEFERRABLE INITIALLY DEFERRED,
  "meetingId" TEXT REFERENCES "meetings"(id) DEFERRABLE INITIALLY DEFERRED,
  "day" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE "suggestions" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "kind" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "projectId" TEXT REFERENCES "projects"(id) DEFERRABLE INITIALLY DEFERRED,
  "taskId" TEXT REFERENCES "tasks"(id) DEFERRABLE INITIALLY DEFERRED,
  "title" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "due" TEXT,
  "link" TEXT CHECK (json_valid("link")),
  "steps" TEXT NOT NULL CHECK (json_valid("steps")),
  "state" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE "activities" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "projectId" TEXT REFERENCES "projects"(id) DEFERRABLE INITIALLY DEFERRED,
  "kind" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "url" TEXT,
  "at" INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE "workDays" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "kind" TEXT NOT NULL,
  "start" INTEGER,
  "end" INTEGER,
  "rest" INTEGER,
  "updatedAt" INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE "workEntries" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "day" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "minutes" INTEGER,
  "projectId" TEXT REFERENCES "projects"(id) DEFERRABLE INITIALLY DEFERRED,
  "projectName" TEXT,
  "taskId" TEXT REFERENCES "tasks"(id) DEFERRABLE INITIALLY DEFERRED,
  "meetingId" TEXT REFERENCES "meetings"(id) DEFERRABLE INITIALLY DEFERRED,
  "meetingDay" TEXT,
  "link" TEXT CHECK (json_valid("link")),
  "note" TEXT NOT NULL,
  "markedAt" INTEGER,
  "markedMinutes" INTEGER,
  "pos" REAL NOT NULL,
  "createdAt" INTEGER NOT NULL,
  "updatedAt" INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TABLE "app" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "focus" TEXT REFERENCES "tasks"(id) DEFERRABLE INITIALLY DEFERRED
) STRICT, WITHOUT ROWID;
CREATE TABLE journal (
        id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, ref INTEGER,
        text TEXT NOT NULL, about TEXT NOT NULL, undoable INTEGER NOT NULL, changes TEXT NOT NULL
      ) STRICT;
CREATE INDEX journal_at ON journal (at);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT, WITHOUT ROWID;
INSERT INTO app (id, focus) VALUES ('app', NULL);
PRAGMA application_id = 1095980097;
PRAGMA user_version = 3;
