package de.vinz.openfls.domains.assistancePlans.dto

import jakarta.validation.constraints.Positive

data class AssistancePlanSettingsUpdateRequest(
    @field:Positive
    val endWarningDays: Int = 0,

    @field:Positive
    val endCriticalDays: Int = 0,

    @field:Positive
    val serviceStaleWarningDays: Int = 0,

    @field:Positive
    val serviceStaleCriticalDays: Int = 0,

    @field:Positive
    val weeklyOverviewWeeks: Int = 0,

    @field:Positive
    val crisisPlanReviewDays: Int = 0
)
