-- Wochenplanung: Abweichung (Wochenminuten) zwischen Soll und Geleistet plus offen Geplant, ab der ein Hilfeplan als abweichend gilt.
ALTER TABLE `institutions`
    ADD COLUMN `allocation_coverage_threshold_minutes` int NOT NULL DEFAULT 30;
