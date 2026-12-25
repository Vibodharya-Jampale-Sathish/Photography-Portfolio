-- City and Buildings become Architecture, and the starter biography mentions animals and planes.
UPDATE photos SET series = 'Architecture' WHERE series IN ('City', 'Buildings');

UPDATE settings
SET value = replace(value, 'birds and insects, and the city with its buildings.', 'birds, animals and insects, planes, and scenic architecture.')
WHERE key = 'bio';
