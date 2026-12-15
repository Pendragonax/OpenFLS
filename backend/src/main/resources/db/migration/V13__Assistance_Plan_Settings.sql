CREATE TABLE `assistance_plan_settings` (
    `id` bigint NOT NULL,
    `end_warning_days` int NOT NULL,
    `end_critical_days` int NOT NULL,
    PRIMARY KEY (`id`)
);

INSERT INTO `assistance_plan_settings` (`id`, `end_warning_days`, `end_critical_days`) VALUES (1, 30, 7);

CREATE TABLE `assistance_plan_settings_audit_logs` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `changed_at` datetime NOT NULL,
    `actor` varchar(128) NOT NULL,
    `before_end_warning_days` int NOT NULL,
    `after_end_warning_days` int NOT NULL,
    `before_end_critical_days` int NOT NULL,
    `after_end_critical_days` int NOT NULL,
    PRIMARY KEY (`id`),
    INDEX `idx_assistance_plan_settings_audit_logs_changed_at` (`changed_at`)
);
