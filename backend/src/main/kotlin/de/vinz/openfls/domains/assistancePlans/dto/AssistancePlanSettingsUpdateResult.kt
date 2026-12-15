package de.vinz.openfls.domains.assistancePlans.dto

sealed class AssistancePlanSettingsUpdateResult {
    data class Success(val response: AssistancePlanSettingsResponse) : AssistancePlanSettingsUpdateResult()
    data class InvalidRange(val message: String) : AssistancePlanSettingsUpdateResult()
}
