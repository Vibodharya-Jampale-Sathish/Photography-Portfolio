-- Adds what gets photographed to the starter biography. Leaves a biography edited in the Studio alone.
UPDATE settings
SET value = replace(value, 'I add to the collection as I go', 'You''ll find landscapes and the ocean, flowers and plants, birds and insects, and the city with its buildings. I add to the collection as I go')
WHERE key = 'bio' AND instr(value, 'I add to the collection as I go') > 0 AND instr(value, 'landscapes and the ocean') = 0;
