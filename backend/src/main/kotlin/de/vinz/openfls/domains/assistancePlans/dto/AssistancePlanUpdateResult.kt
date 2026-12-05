package de.vinz.openfls.domains.assistancePlans.dto

sealed class AssistancePlanUpdateResult {
    data class Success(val response: AssistancePlanResponse) : AssistancePlanUpdateResult()
    data object NotFound : AssistancePlanUpdateResult()
    data object HourModeChanged : AssistancePlanUpdateResult()
    data class InvalidHours(val reason: String) : AssistancePlanUpdateResult()
    data object HourCorridorNotFound : AssistancePlanUpdateResult()
    data object ClientNotFound : AssistancePlanUpdateResult()
    data object ClientArchived : AssistancePlanUpdateResult()
    data object InstitutionNotFound : AssistancePlanUpdateResult()
    data object SponsorNotFound : AssistancePlanUpdateResult()
    data object InvalidPeriod : AssistancePlanUpdateResult()

    /** Leistungen des Plans lägen nach der Änderung außerhalb des Zeitraums. */
    data class ServicesOutsidePeriod(val count: Long) : AssistancePlanUpdateResult()

    /** Ziele entfernen darf nur ein Admin. */
    data object GoalRemovalForbidden : AssistancePlanUpdateResult()

    /** Das zu entfernende Ziel hat noch Leistungen oder Evaluationen. */
    data class GoalInUse(val goalTitle: String, val serviceCount: Long, val evaluationCount: Long) : AssistancePlanUpdateResult()
    data object HourTypeNotFound : AssistancePlanUpdateResult()
}
