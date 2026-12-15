-- Kontingent: Wochenstunden als ganze Minuten statt Dezimalstunden (B7 Stufe a). 1,45 h wird zu 87 min.
ALTER TABLE `contingents` ADD COLUMN `weekly_minutes` int NOT NULL DEFAULT 0;
UPDATE `contingents` SET `weekly_minutes` = ROUND(`weekly_service_hours` * 60);
ALTER TABLE `contingents` DROP COLUMN `weekly_service_hours`;
ALTER TABLE `contingents` ALTER COLUMN `weekly_minutes` DROP DEFAULT;
