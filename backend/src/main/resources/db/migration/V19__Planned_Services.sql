-- Geplante Leistungen: Terminplanung je Hilfeplan (nur Planung, noch keine Ist-Leistung).
-- Jede geplante Leistung gehört zu einer Serie; ein Einzeltermin ist eine Serie mit Wiederholung NONE.
-- Planung ist keine Dokumentation: Stundentyp, Ziele, Kategorien und Zuweisung blockieren kein Löschen, sie fallen aus dem Termin heraus.
CREATE TABLE `planned_service_series`
(
    `id`                 bigint      NOT NULL AUTO_INCREMENT,
    `assistance_plan_id` bigint      NOT NULL,
    `recurrence_type`    varchar(16) NOT NULL,
    `interval_count`     int         NOT NULL,
    `weekdays_mask`      int         NOT NULL,
    `series_start`       date        NOT NULL,
    `series_until`       date        NOT NULL,
    `start_time`         time        NOT NULL,
    `end_time`           time        NOT NULL,
    PRIMARY KEY (`id`),
    KEY `IDX_PLANNED_SERIES_PLAN` (`assistance_plan_id`),
    CONSTRAINT `FK_PLANNED_SERIES_PLANS` FOREIGN KEY (`assistance_plan_id`) REFERENCES `assistance_plans` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `planned_services`
(
    `id`                   bigint        NOT NULL AUTO_INCREMENT,
    `series_id`            bigint        NOT NULL,
    `assistance_plan_id`   bigint        NOT NULL,
    `client_id`            bigint        NOT NULL,
    `institution_id`       bigint        NOT NULL,
    `start`                datetime      NOT NULL,
    `end`                  datetime      NOT NULL,
    `status`               varchar(16)   NOT NULL,
    `title`                varchar(64)   NOT NULL,
    `content`              varchar(1024) NOT NULL,
    `group_service`        bit(1)        NOT NULL,
    `hour_type_id`         bigint        DEFAULT NULL,
    `assigned_employee_id` bigint        DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `IDX_PLANNED_SERVICES_SERIES` (`series_id`),
    KEY `IDX_PLANNED_SERVICES_CLIENT_START` (`client_id`, `start`),
    KEY `IDX_PLANNED_SERVICES_INSTITUTION_START` (`institution_id`, `start`),
    KEY `IDX_PLANNED_SERVICES_PLAN` (`assistance_plan_id`),
    KEY `IDX_PLANNED_SERVICES_EMPLOYEE_START` (`assigned_employee_id`, `start`),
    CONSTRAINT `FK_PLANNED_SERVICES_SERIES` FOREIGN KEY (`series_id`) REFERENCES `planned_service_series` (`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_PLANNED_SERVICES_PLANS` FOREIGN KEY (`assistance_plan_id`) REFERENCES `assistance_plans` (`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_PLANNED_SERVICES_CLIENTS` FOREIGN KEY (`client_id`) REFERENCES `client` (`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_PLANNED_SERVICES_INSTITUTIONS` FOREIGN KEY (`institution_id`) REFERENCES `institutions` (`id`),
    CONSTRAINT `FK_PLANNED_SERVICES_HOUR_TYPES` FOREIGN KEY (`hour_type_id`) REFERENCES `hour_types` (`id`) ON DELETE SET NULL,
    CONSTRAINT `FK_PLANNED_SERVICES_EMPLOYEES` FOREIGN KEY (`assigned_employee_id`) REFERENCES `employees` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `planned_service_goals`
(
    `planned_service_id` bigint NOT NULL,
    `goal_id`            bigint NOT NULL,
    PRIMARY KEY (`planned_service_id`, `goal_id`),
    KEY `IDX_PLANNED_SERVICE_GOALS_GOAL` (`goal_id`),
    CONSTRAINT `FK_PLANNED_SERVICE_GOALS_SERVICES` FOREIGN KEY (`planned_service_id`) REFERENCES `planned_services` (`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_PLANNED_SERVICE_GOALS_GOALS` FOREIGN KEY (`goal_id`) REFERENCES `goals` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `planned_service_categories`
(
    `planned_service_id` bigint NOT NULL,
    `category_id`        bigint NOT NULL,
    PRIMARY KEY (`planned_service_id`, `category_id`),
    KEY `IDX_PLANNED_SERVICE_CATEGORIES_CATEGORY` (`category_id`),
    CONSTRAINT `FK_PLANNED_SERVICE_CATEGORIES_SERVICES` FOREIGN KEY (`planned_service_id`) REFERENCES `planned_services` (`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_PLANNED_SERVICE_CATEGORIES_CATEGORIES` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `planned_service_audit_logs`
(
    `id`                 bigint       NOT NULL AUTO_INCREMENT,
    `series_id`          bigint       NOT NULL,
    `planned_service_id` bigint       DEFAULT NULL,
    `action`             varchar(16)  NOT NULL,
    `changed_at`         datetime     NOT NULL,
    `actor`              varchar(128) NOT NULL,
    `title`              varchar(64)  NOT NULL,
    `first_start`        datetime     NOT NULL,
    `last_start`         datetime     NOT NULL,
    `occurrence_count`   int          NOT NULL,
    PRIMARY KEY (`id`),
    INDEX `idx_planned_service_audit_logs_series` (`series_id`),
    INDEX `idx_planned_service_audit_logs_changed_at` (`changed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
