CREATE TABLE IF NOT EXISTS speaker_reviews (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  revision_id INT UNSIGNED NOT NULL,
  reviewer_id INT UNSIGNED NOT NULL,
  decision ENUM('approved','changes_requested') NOT NULL,
  comment TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (revision_id,id),
  FOREIGN KEY (revision_id) REFERENCES speaker_revisions(id),
  FOREIGN KEY (reviewer_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS published_speaker_revisions (
  speaker_id INT UNSIGNED PRIMARY KEY,
  revision_id INT UNSIGNED NOT NULL UNIQUE,
  FOREIGN KEY (speaker_id) REFERENCES published_speakers(speaker_id) ON DELETE CASCADE,
  FOREIGN KEY (revision_id) REFERENCES speaker_revisions(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS conference_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  setting_value VARCHAR(500) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS resource_overrides (
  theme_id TINYINT UNSIGNED PRIMARY KEY,
  description VARCHAR(1200) NOT NULL,
  references_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS session_codes (
  session_id INT UNSIGNED PRIMARY KEY,
  code_hash CHAR(64) CHARACTER SET ascii NOT NULL UNIQUE,
  secret_box VARCHAR(255) CHARACTER SET ascii NOT NULL,
  opens_at DATETIME NOT NULL,
  closes_at DATETIME NOT NULL,
  closed_at DATETIME,
  FOREIGN KEY (session_id) REFERENCES sessions(id),
  CHECK (opens_at < closes_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS announcement_mail (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  announcement_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  retry_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME,
  last_error VARCHAR(96),
  UNIQUE (announcement_id,user_id),
  INDEX (sent_at,retry_at,id),
  FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;
