-- Lets the Studio show how much of the free photo storage is used.
ALTER TABLE photos ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0;
