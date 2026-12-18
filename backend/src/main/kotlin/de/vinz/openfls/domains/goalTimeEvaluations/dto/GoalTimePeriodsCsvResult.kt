package de.vinz.openfls.domains.goalTimeEvaluations.dto

sealed class GoalTimePeriodsCsvResult {
    data class Success(val fileName: String, val csv: String) : GoalTimePeriodsCsvResult()
    data object AssistancePlanNotFound : GoalTimePeriodsCsvResult()
    data object Forbidden : GoalTimePeriodsCsvResult()
    data object NoGoalFoundForHourType : GoalTimePeriodsCsvResult()
}
