-- Zuteilungen: Anteile eines Hilfeplans je Mitarbeiter:in (nur Planung/Auswertung der Leitung).
ALTER TABLE `institutions`
    ADD COLUMN `allocation_enabled` bit(1) NOT NULL DEFAULT b'1',
    ADD COLUMN `allocation_factor_enabled` bit(1) NOT NULL DEFAULT b'1',
    ADD COLUMN `allocation_planned_vacation_days` int NOT NULL DEFAULT 30,
    ADD COLUMN `allocation_planned_sick_days` int NOT NULL DEFAULT 15,
    ADD COLUMN `allocation_threshold_minutes` int NOT NULL DEFAULT 30;

-- Ein Zuteilungsstand gilt ab `valid_from`, bis ein neuerer Stand desselben Hilfeplans gilt oder der Plan endet.
CREATE TABLE `allocation_sets`
(
    `id`                 bigint NOT NULL AUTO_INCREMENT,
    `assistance_plan_id` bigint NOT NULL,
    `valid_from`         date   NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `UQ_ALLOCATION_SETS_PLAN_VALID_FROM` (`assistance_plan_id`, `valid_from`),
    CONSTRAINT `FK_ALLOCATION_SETS_ASSISTANCE_PLANS` FOREIGN KEY (`assistance_plan_id`) REFERENCES `assistance_plans` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `allocation_shares`
(
    `id`                bigint NOT NULL AUTO_INCREMENT,
    `allocation_set_id` bigint NOT NULL,
    `employee_id`       bigint NOT NULL,
    `percent`           int    NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `UQ_ALLOCATION_SHARES_SET_EMPLOYEE` (`allocation_set_id`, `employee_id`),
    KEY `IDX_ALLOCATION_SHARES_EMPLOYEE` (`employee_id`),
    CONSTRAINT `FK_ALLOCATION_SHARES_SETS` FOREIGN KEY (`allocation_set_id`) REFERENCES `allocation_sets` (`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_ALLOCATION_SHARES_EMPLOYEES` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE CASCADE,
    CONSTRAINT `CHK_ALLOCATION_SHARES_PERCENT` CHECK (`percent` BETWEEN 1 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `allocation_audit_logs`
(
    `id`                 bigint       NOT NULL AUTO_INCREMENT,
    `assistance_plan_id` bigint       NOT NULL,
    `action`             varchar(16)  NOT NULL,
    `valid_from`         date         NOT NULL,
    `employee_name`      varchar(255) NOT NULL,
    `before_percent`     int          DEFAULT NULL,
    `after_percent`      int          DEFAULT NULL,
    `changed_at`         datetime     NOT NULL,
    `actor`              varchar(128) NOT NULL,
    PRIMARY KEY (`id`),
    INDEX `idx_allocation_audit_logs_plan` (`assistance_plan_id`),
    INDEX `idx_allocation_audit_logs_changed_at` (`changed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
