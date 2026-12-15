package de.vinz.openfls.domains.assistancePlans.dto

sealed class AssistancePlanDeleteResult {
    data class Success(val response: AssistancePlanResponse) : AssistancePlanDeleteResult()
    data object NotFound : AssistancePlanDeleteResult()

    /** Abhängige Daten verhindern das Löschen (Bezeichnung → Anzahl). */
    data class InUse(val usages: Map<String, Long>) : AssistancePlanDeleteResult()
}
