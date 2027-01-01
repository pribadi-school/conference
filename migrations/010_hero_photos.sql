CREATE TABLE IF NOT EXISTS hero_photos (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  label VARCHAR(200) NOT NULL,
  starter_asset VARCHAR(32) DEFAULT NULL UNIQUE,
  image MEDIUMBLOB DEFAULT NULL,
  visible BOOLEAN NOT NULL DEFAULT TRUE,
  INDEX hero_visible (visible, id)
) ENGINE=InnoDB;

INSERT IGNORE INTO hero_photos (id, label, starter_asset) VALUES
  (1, 'Portrait 1', 'collage-2.webp'),
  (2, 'Portrait 2', 'waist-5.webp'),
  (3, 'Portrait 3', 'waist-6.webp'),
  (4, 'Portrait 4', 'waist-10.webp'),
  (5, 'Portrait 5', 'collage-9.webp'),
  (6, 'Portrait 6', 'collage-7.webp'),
  (7, 'Portrait 7', 'waist-3.webp'),
  (8, 'Portrait 8', 'collage-8.webp'),
  (9, 'Portrait 9', 'waist-4.webp'),
  (10, 'Portrait 10', 'collage-1.webp');
