SET @crop_migration = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='speaker_revisions' AND COLUMN_NAME='crop_x'),
  'SELECT 1',
  'ALTER TABLE speaker_revisions
    ADD COLUMN crop_x DECIMAL(8,7) NOT NULL DEFAULT 0.5000000,
    ADD COLUMN crop_y DECIMAL(8,7) NOT NULL DEFAULT 0.3846154'
);
PREPARE crop_migration FROM @crop_migration;
EXECUTE crop_migration;
DEALLOCATE PREPARE crop_migration;

SET @studio_migration = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='photo_studio_jobs' AND COLUMN_NAME='portal'),
  'SELECT 1',
  'ALTER TABLE photo_studio_jobs ADD COLUMN portal ENUM(''admin'',''speaker'') NOT NULL DEFAULT ''admin'''
);
PREPARE studio_migration FROM @studio_migration;
EXECUTE studio_migration;
DEALLOCATE PREPARE studio_migration;
