package de.vinz.openfls.domains.goalTimeEvaluations.dto

/** Kennzahl der Stundentabelle; [ALL] liefert alle drei Blöcke untereinander. */
enum class GoalTimeEvaluationCsvMetric(val fileName: String) {
    EXECUTED("geleistet"),
    APPROVED("genehmigt"),
    LEFT("uebrig"),
    ALL("alle")
}
