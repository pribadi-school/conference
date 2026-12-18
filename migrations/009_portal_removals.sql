CREATE TABLE IF NOT EXISTS removed_speakers (
  speaker_id INT UNSIGNED PRIMARY KEY,
  FOREIGN KEY (speaker_id) REFERENCES speakers(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS removed_participants (
  user_id INT UNSIGNED PRIMARY KEY,
  FOREIGN KEY (user_id) REFERENCES participant_profiles(user_id)
) ENGINE=InnoDB;
