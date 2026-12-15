package de.vinz.openfls.domains.assistancePlans.dto

sealed class AssistancePlanServiceViewResult {
    /** Fertige CSV-Datei der Ansicht. */
    data class Success(val csv: String) : AssistancePlanServiceViewResult()
    data object NotFound : AssistancePlanServiceViewResult()
    data object InvalidMonth : AssistancePlanServiceViewResult()

    /** Der Monat enthält keine sichtbaren Leistungen. */
    data object Empty : AssistancePlanServiceViewResult()
}
