ALTER TABLE `assistance_plan_settings`
    ADD COLUMN `service_stale_warning_days` int NOT NULL DEFAULT 14,
    ADD COLUMN `service_stale_critical_days` int NOT NULL DEFAULT 28,
    ADD COLUMN `weekly_overview_weeks` int NOT NULL DEFAULT 12;

ALTER TABLE `assistance_plan_settings_audit_logs`
    ADD COLUMN `before_service_stale_warning_days` int NOT NULL DEFAULT 0,
    ADD COLUMN `after_service_stale_warning_days` int NOT NULL DEFAULT 0,
    ADD COLUMN `before_service_stale_critical_days` int NOT NULL DEFAULT 0,
    ADD COLUMN `after_service_stale_critical_days` int NOT NULL DEFAULT 0,
    ADD COLUMN `before_weekly_overview_weeks` int NOT NULL DEFAULT 0,
    ADD COLUMN `after_weekly_overview_weeks` int NOT NULL DEFAULT 0;
