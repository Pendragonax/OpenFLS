CREATE TABLE `client_document`
(
    `id`               bigint       NOT NULL AUTO_INCREMENT,
    `client_id`        bigint       NOT NULL,
    `type`             varchar(32)  NOT NULL,
    `file_name`        varchar(255) NOT NULL,
    `content_type`     varchar(100) NOT NULL,
    `size_bytes`       bigint       NOT NULL,
    `sha256`           char(64)     NOT NULL,
    `issued_on`        date         NOT NULL,
    `last_reviewed_at` datetime,
    `last_reviewed_by` varchar(128),
    `uploaded_at`      datetime     NOT NULL,
    `uploaded_by`      varchar(128) NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `UQ_CLIENT_DOCUMENT_CLIENT_TYPE` (`client_id`, `type`),
    CONSTRAINT `FK_CLIENT_DOCUMENT_CLIENT` FOREIGN KEY (`client_id`) REFERENCES `client` (`id`)
);

CREATE TABLE `client_document_content`
(
    `document_id` bigint   NOT NULL,
    `content`     longblob NOT NULL,
    PRIMARY KEY (`document_id`),
    CONSTRAINT `FK_CLIENT_DOCUMENT_CONTENT_DOCUMENT` FOREIGN KEY (`document_id`) REFERENCES `client_document` (`id`) ON DELETE CASCADE
);

CREATE TABLE `client_document_audit_logs`
(
    `id`          bigint       NOT NULL AUTO_INCREMENT,
    `client_id`   bigint       NOT NULL,
    `type`        varchar(32)  NOT NULL,
    `action`      varchar(16)  NOT NULL,
    `changed_at`  datetime     NOT NULL,
    `actor`       varchar(128) NOT NULL,
    `issued_on`   date,
    `file_name`   varchar(255),
    `size_bytes`  bigint,
    PRIMARY KEY (`id`),
    INDEX `IDX_CLIENT_DOCUMENT_AUDIT_LOGS_CLIENT` (`client_id`)
);

ALTER TABLE `assistance_plan_settings`
    ADD COLUMN `crisis_plan_review_days` int NOT NULL DEFAULT 180;

ALTER TABLE `assistance_plan_settings_audit_logs`
    ADD COLUMN `before_crisis_plan_review_days` int NOT NULL DEFAULT 0,
    ADD COLUMN `after_crisis_plan_review_days` int NOT NULL DEFAULT 0;
