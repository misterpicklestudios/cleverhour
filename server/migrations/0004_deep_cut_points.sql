-- Deep Cut hardly counted: nobody passed 30 of 100. Same rule as pointsFor in shared/ranking.ts.
UPDATE results SET points = MIN(100, CAST(ROUND(CASE
  WHEN score <= 100 THEN score / 2.0
  WHEN score <= 300 THEN 50 + (score - 100) * 3 / 20.0
  ELSE 80 + (score - 300) / 10.0 END) AS INTEGER))
WHERE game = 'deep-cut';
