SET @topic_migration = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='session_revisions' AND COLUMN_NAME='topic_speaker_id'),
  'SELECT 1',
  'ALTER TABLE session_revisions
    MODIFY session_id INT UNSIGNED NULL,
    ADD COLUMN topic_speaker_id INT UNSIGNED NULL,
    ADD INDEX (topic_speaker_id,id),
    ADD CONSTRAINT fk_topic_speaker FOREIGN KEY (topic_speaker_id) REFERENCES speakers(id),
    ADD CONSTRAINT chk_revision_owner CHECK ((session_id IS NULL) <> (topic_speaker_id IS NULL))'
);
PREPARE topic_migration FROM @topic_migration;
EXECUTE topic_migration;
DEALLOCATE PREPARE topic_migration;
