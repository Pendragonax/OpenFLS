package de.vinz.openfls.domains.goalTimeEvaluations.dto

/** Pro Monat oder aufsummiert (seit Planbeginn), wie in der Stundenauswertung. */
enum class GoalTimeEvaluationCsvView(val fileName: String) {
    MONTH("monat"),
    SUMMED("summiert")
}
