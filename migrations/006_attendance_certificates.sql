CREATE TABLE IF NOT EXISTS attendance_credits (
  user_id INT UNSIGNED NOT NULL,
  session_id INT UNSIGNED NOT NULL,
  day_id TINYINT UNSIGNED NOT NULL,
  event_kind ENUM('keynote','session') NOT NULL,
  PRIMARY KEY (user_id,session_id),
  FOREIGN KEY (user_id,session_id) REFERENCES attendance(user_id,session_id),
  FOREIGN KEY (day_id) REFERENCES conference_days(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS attendance_attempts (
  user_id INT UNSIGNED PRIMARY KEY,
  window_started_at DATETIME NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL,
  FOREIGN KEY (user_id) REFERENCES participant_profiles(user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS speaker_premieres (
  speaker_id INT UNSIGNED NOT NULL,
  session_id INT UNSIGNED NOT NULL,
  aired_at DATETIME NOT NULL,
  PRIMARY KEY (speaker_id,session_id),
  FOREIGN KEY (speaker_id) REFERENCES speakers(id),
  FOREIGN KEY (session_id) REFERENCES sessions(id)
) ENGINE=InnoDB;

INSERT INTO speaker_premieres (speaker_id,session_id,aired_at)
SELECT link.speaker_id,p.session_id,p.aired_at FROM production_status p
JOIN session_speakers link ON link.session_id=p.session_id WHERE p.aired_at IS NOT NULL
ON DUPLICATE KEY UPDATE speaker_premieres.aired_at=speaker_premieres.aired_at;

CREATE TABLE IF NOT EXISTS certificates (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  kind ENUM('participant','speaker') NOT NULL,
  recipient_name VARCHAR(255) NOT NULL,
  attended_total TINYINT UNSIGNED,
  signatory_one VARCHAR(180) NOT NULL,
  signatory_two VARCHAR(180) NOT NULL,
  verify_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  verify_origin VARCHAR(255) NOT NULL,
  issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id,kind),
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS certificate_mail (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  certificate_id INT UNSIGNED NOT NULL,
  requested_by INT UNSIGNED NOT NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  retry_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME,
  last_error VARCHAR(96),
  INDEX (sent_at,retry_at,id),
  INDEX (certificate_id,id),
  FOREIGN KEY (certificate_id) REFERENCES certificates(id),
  FOREIGN KEY (requested_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
