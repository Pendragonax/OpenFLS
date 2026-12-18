-- Geplante Leistungen ohne Uhrzeit: Der genaue Zeitpunkt wird erst beim Übernehmen festgelegt.
-- `planned_date` ist der Termintag (aus `start` übernommen); `start`/`end` und die Serienzeiten sind optional.
ALTER TABLE `planned_services`
    ADD COLUMN `planned_date` date NULL AFTER `institution_id`;
UPDATE `planned_services` SET `planned_date` = DATE(`start`);
ALTER TABLE `planned_services`
    MODIFY COLUMN `planned_date` date NOT NULL,
    MODIFY COLUMN `start` datetime NULL,
    MODIFY COLUMN `end` datetime NULL,
    ADD KEY `IDX_PLANNED_SERVICES_CLIENT_DATE` (`client_id`, `planned_date`),
    ADD KEY `IDX_PLANNED_SERVICES_INSTITUTION_DATE` (`institution_id`, `planned_date`);

ALTER TABLE `planned_service_series`
    MODIFY COLUMN `start_time` time NULL,
    MODIFY COLUMN `end_time` time NULL;
