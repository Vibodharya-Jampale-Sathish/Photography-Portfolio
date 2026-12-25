-- Nine subjects grouped into five collections.
UPDATE photos SET series = 'Landscapes' WHERE series = 'Ocean';
UPDATE photos SET series = 'Wildlife' WHERE series IN ('Birds', 'Animals', 'Insects');
UPDATE photos SET series = 'Flora' WHERE series IN ('Flowers', 'Plants');
UPDATE photos SET series = 'Aviation' WHERE series = 'Planes';
