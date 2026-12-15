CREATE TABLE `assistance_plan_audit_logs` (
    `id` bigint NOT NULL AUTO_INCREMENT,
    `assistance_plan_id` bigint NOT NULL,
    `action` varchar(16) NOT NULL,
    `subject` varchar(16) NOT NULL,
    `subject_label` varchar(255),
    `field` varchar(32),
    `before_value` varchar(1024),
    `after_value` varchar(1024),
    `changed_at` datetime NOT NULL,
    `actor` varchar(128) NOT NULL,
    PRIMARY KEY (`id`),
    INDEX `idx_assistance_plan_audit_logs_plan` (`assistance_plan_id`),
    INDEX `idx_assistance_plan_audit_logs_changed_at` (`changed_at`)
);
