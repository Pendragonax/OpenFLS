package de.vinz.openfls.domains.assistancePlans.dto

sealed class AssistancePlanGoalActivityResult {
    data class Success(val response: AssistancePlanGoalActivityResponse) : AssistancePlanGoalActivityResult()
    data object NotFound : AssistancePlanGoalActivityResult()
}
