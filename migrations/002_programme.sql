CREATE TABLE IF NOT EXISTS conference_days (
  id TINYINT UNSIGNED PRIMARY KEY,
  event_date DATE NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS programme_slots (
  id INT UNSIGNED PRIMARY KEY,
  day_id TINYINT UNSIGNED NOT NULL,
  starts_wib TIME NOT NULL,
  ends_wib TIME NOT NULL,
  UNIQUE (day_id,starts_wib),
  FOREIGN KEY (day_id) REFERENCES conference_days(id),
  CHECK (ends_wib > starts_wib)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sessions (
  id INT UNSIGNED PRIMARY KEY,
  slot_id INT UNSIGNED UNIQUE,
  kind ENUM('keynote','session') NOT NULL,
  title VARCHAR(255),
  FOREIGN KEY (slot_id) REFERENCES programme_slots(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS speakers (
  id INT UNSIGNED PRIMARY KEY,
  display_name VARCHAR(255) NOT NULL,
  field VARCHAR(255),
  user_id INT UNSIGNED UNIQUE,
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS speaker_allowlist (
  email VARCHAR(254) COLLATE utf8mb4_bin PRIMARY KEY,
  speaker_id INT UNSIGNED UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (speaker_id) REFERENCES speakers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS session_speakers (
  session_id INT UNSIGNED NOT NULL,
  speaker_id INT UNSIGNED NOT NULL,
  position_no TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (session_id,speaker_id),
  UNIQUE (session_id,position_no),
  FOREIGN KEY (session_id) REFERENCES sessions(id),
  FOREIGN KEY (speaker_id) REFERENCES speakers(id)
) ENGINE=InnoDB;
