CREATE TABLE IF NOT EXISTS photo_studio_jobs (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  label VARCHAR(160) NOT NULL,
  preset VARCHAR(24) NOT NULL,
  status ENUM('queued','processing','ready','failed') NOT NULL DEFAULT 'queued',
  source MEDIUMBLOB DEFAULT NULL,
  result MEDIUMBLOB DEFAULT NULL,
  started_at DATETIME DEFAULT NULL,
  hero_photo_id INT UNSIGNED DEFAULT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (hero_photo_id) REFERENCES hero_photos(id),
  INDEX photo_studio_queue (status, id),
  INDEX photo_studio_owner (user_id, id)
) ENGINE=InnoDB;
