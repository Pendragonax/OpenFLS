-- Übernahme einer geplanten Leistung: Verweis auf die dabei erfasste Leistung. Eindeutig, damit sie nur einmal übernommen werden kann.
-- Wird die Leistung gelöscht, setzt das Backend den Termin vorher auf offen zurück; die Regel hier ist nur ein Sicherheitsnetz.
ALTER TABLE `planned_services`
    ADD COLUMN `taken_over_service_id` bigint DEFAULT NULL,
    ADD UNIQUE KEY `UQ_PLANNED_SERVICES_TAKEN_OVER_SERVICE` (`taken_over_service_id`),
    ADD CONSTRAINT `FK_PLANNED_SERVICES_TAKEN_OVER_SERVICE` FOREIGN KEY (`taken_over_service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL;
