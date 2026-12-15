package de.vinz.openfls.domains.assistancePlans.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.LocalDateTime

@Entity
@Table(name = "assistance_plan_settings_audit_logs")
class AssistancePlanSettingsAuditLog(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long = 0,

    @Column(name = "changed_at", nullable = false)
    var changedAt: LocalDateTime = LocalDateTime.MIN,

    @Column(nullable = false, length = 128)
    var actor: String = "system",

    var beforeEndWarningDays: Int = 0,
    var afterEndWarningDays: Int = 0,
    var beforeEndCriticalDays: Int = 0,
    var afterEndCriticalDays: Int = 0,
    var beforeServiceStaleWarningDays: Int = 0,
    var afterServiceStaleWarningDays: Int = 0,
    var beforeServiceStaleCriticalDays: Int = 0,
    var afterServiceStaleCriticalDays: Int = 0,
    var beforeWeeklyOverviewWeeks: Int = 0,
    var afterWeeklyOverviewWeeks: Int = 0,
    var beforeCrisisPlanReviewDays: Int = 0,
    var afterCrisisPlanReviewDays: Int = 0
)
