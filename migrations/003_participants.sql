CREATE TABLE IF NOT EXISTS participant_profiles (
  user_id INT UNSIGNED PRIMARY KEY,
  certificate_name VARCHAR(150) NOT NULL,
  institution VARCHAR(180) NOT NULL,
  occupation VARCHAR(100) NOT NULL,
  city VARCHAR(100) NOT NULL,
  registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS plans (
  user_id INT UNSIGNED NOT NULL,
  session_id INT UNSIGNED NOT NULL,
  added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id,session_id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (session_id) REFERENCES sessions(id)
) ENGINE=InnoDB;

-- Only explicitly published snapshots are visible to participants and guests.
CREATE TABLE IF NOT EXISTS published_speakers (
  speaker_id INT UNSIGNED PRIMARY KEY,
  display_name VARCHAR(255) NOT NULL,
  speaker_role VARCHAR(255) NOT NULL,
  bio TEXT NOT NULL,
  photo_key VARCHAR(128),
  published_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (speaker_id) REFERENCES speakers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS published_sessions (
  session_id INT UNSIGNED PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  abstract_text TEXT NOT NULL,
  language_code ENUM('EN','ID','EN/ID'),
  published_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES sessions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS streams (
  day_id TINYINT UNSIGNED PRIMARY KEY,
  youtube_id CHAR(11) CHARACTER SET ascii NOT NULL,
  FOREIGN KEY (day_id) REFERENCES conference_days(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS announcements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  audience ENUM('all','participants','speakers') NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS announcement_reads (
  announcement_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (announcement_id,user_id),
  FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS attendance (
  user_id INT UNSIGNED NOT NULL,
  session_id INT UNSIGNED NOT NULL,
  confirmed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id,session_id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (session_id) REFERENCES sessions(id)
) ENGINE=InnoDB;
