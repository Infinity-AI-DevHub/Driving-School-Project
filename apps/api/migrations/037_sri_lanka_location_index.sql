CREATE TABLE IF NOT EXISTS sri_lanka_location_index (
  search_name VARCHAR(180) COLLATE utf8mb4_bin NOT NULL,
  label VARCHAR(255) NOT NULL,
  locality VARCHAR(255) NOT NULL,
  kind ENUM('house','street','landmark') NOT NULL,
  latitude DECIMAL(8,5) NOT NULL,
  longitude DECIMAL(8,5) NOT NULL,
  PRIMARY KEY (search_name, latitude, longitude)
);
