package de.vinz.openfls.domains.goalTimeEvaluations.dto

sealed class GoalTimePeriodsResult {
    data class Success(val response: GoalTimePeriodsResponse) : GoalTimePeriodsResult()
    data object AssistancePlanNotFound : GoalTimePeriodsResult()
    data object Forbidden : GoalTimePeriodsResult()
    data object NoGoalFoundForHourType : GoalTimePeriodsResult()
}
