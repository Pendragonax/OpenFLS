package de.vinz.openfls.domains.goalTimeEvaluations.dto

sealed class GoalTimeEvaluationCsvResult {
    data class Success(val fileName: String, val csv: String) : GoalTimeEvaluationCsvResult()
    data object AssistancePlanNotFound : GoalTimeEvaluationCsvResult()
    data object Forbidden : GoalTimeEvaluationCsvResult()
    data object NoGoalFoundForHourType : GoalTimeEvaluationCsvResult()
}
