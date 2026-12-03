-- V9 (renamed from V8 on 2026-12-03: main already has V8__disruptions; never applied in a shared environment).
-- Staff timetable versions may have no source document (decision of 2026-12-02, feature 003 US3):
-- staff define the times as they choose. The versions seeded from the official publications (V7) keep theirs.
ALTER TABLE timetable_version ALTER COLUMN source_url DROP NOT NULL;
ALTER TABLE timetable_version ALTER COLUMN source_document_name DROP NOT NULL;
ALTER TABLE timetable_version ALTER COLUMN source_document_created_at DROP NOT NULL;
ALTER TABLE timetable_version ALTER COLUMN retrieved_at DROP NOT NULL;
