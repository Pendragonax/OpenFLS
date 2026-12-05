package de.vinz.openfls.domains.assistancePlans.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.Table

/** Einstellungen für Hilfepläne; es gibt genau eine Zeile mit der Id [SINGLETON_ID]. */
@Entity
@Table(name = "assistance_plan_settings")
class AssistancePlanSettings(
    @Id
    var id: Long = SINGLETON_ID,

    @Column(name = "end_warning_days", nullable = false)
    var endWarningDays: Int = DEFAULT_END_WARNING_DAYS,

    @Column(name = "end_critical_days", nullable = false)
    var endCriticalDays: Int = DEFAULT_END_CRITICAL_DAYS,

    @Column(name = "service_stale_warning_days", nullable = false)
    var serviceStaleWarningDays: Int = DEFAULT_SERVICE_STALE_WARNING_DAYS,

    @Column(name = "service_stale_critical_days", nullable = false)
    var serviceStaleCriticalDays: Int = DEFAULT_SERVICE_STALE_CRITICAL_DAYS,

    @Column(name = "weekly_overview_weeks", nullable = false)
    var weeklyOverviewWeeks: Int = DEFAULT_WEEKLY_OVERVIEW_WEEKS,

    @Column(name = "crisis_plan_review_days", nullable = false)
    var crisisPlanReviewDays: Int = DEFAULT_CRISIS_PLAN_REVIEW_DAYS
) {
    companion object {
        const val SINGLETON_ID = 1L
        const val DEFAULT_END_WARNING_DAYS = 30
        const val DEFAULT_END_CRITICAL_DAYS = 7
        const val DEFAULT_SERVICE_STALE_WARNING_DAYS = 14
        const val DEFAULT_SERVICE_STALE_CRITICAL_DAYS = 28
        const val DEFAULT_WEEKLY_OVERVIEW_WEEKS = 12
        const val MIN_WEEKLY_OVERVIEW_WEEKS = 4
        const val MAX_WEEKLY_OVERVIEW_WEEKS = 26
        const val DEFAULT_CRISIS_PLAN_REVIEW_DAYS = 180
        const val MIN_CRISIS_PLAN_REVIEW_DAYS = 30
        const val MAX_CRISIS_PLAN_REVIEW_DAYS = 730
    }
}
