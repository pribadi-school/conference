CREATE TABLE IF NOT EXISTS speaker_revisions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  speaker_id INT UNSIGNED NOT NULL,
  author_id INT UNSIGNED NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  speaker_role VARCHAR(255) NOT NULL,
  bio TEXT NOT NULL,
  original_key VARCHAR(128),
  photo_key VARCHAR(128),
  tone ENUM('none','soft','duo') NOT NULL DEFAULT 'none',
  zoom DECIMAL(3,2) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (speaker_id,id),
  FOREIGN KEY (speaker_id) REFERENCES speakers(id),
  FOREIGN KEY (author_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS session_revisions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id INT UNSIGNED NOT NULL,
  author_id INT UNSIGNED NOT NULL,
  action ENUM('draft','submitted') NOT NULL,
  title VARCHAR(255) NOT NULL,
  topic VARCHAR(255) NOT NULL,
  language_code ENUM('EN','ID','EN/ID'),
  abstract_text TEXT NOT NULL,
  slides_link VARCHAR(2048) NOT NULL,
  keywords JSON NOT NULL,
  refs JSON NOT NULL,
  related JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (session_id,id),
  FOREIGN KEY (session_id) REFERENCES sessions(id),
  FOREIGN KEY (author_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS session_reviews (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  revision_id INT UNSIGNED NOT NULL,
  reviewer_id INT UNSIGNED NOT NULL,
  decision ENUM('approved','changes_requested') NOT NULL,
  comment TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX (revision_id,id),
  FOREIGN KEY (revision_id) REFERENCES session_revisions(id),
  FOREIGN KEY (reviewer_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS production_status (
  session_id INT UNSIGNED PRIMARY KEY,
  rehearsal_at DATETIME,
  rehearsed_at DATETIME,
  recording_at DATETIME,
  recorded_at DATETIME,
  edited_at DATETIME,
  aired_at DATETIME,
  FOREIGN KEY (session_id) REFERENCES sessions(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS published_session_revisions (
  session_id INT UNSIGNED PRIMARY KEY,
  revision_id INT UNSIGNED NOT NULL UNIQUE,
  FOREIGN KEY (session_id) REFERENCES published_sessions(session_id) ON DELETE CASCADE,
  FOREIGN KEY (revision_id) REFERENCES session_revisions(id)
) ENGINE=InnoDB;
