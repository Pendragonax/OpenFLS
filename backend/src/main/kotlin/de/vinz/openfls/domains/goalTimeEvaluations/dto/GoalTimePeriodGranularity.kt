package de.vinz.openfls.domains.goalTimeEvaluations.dto

/** Zeitraum-Raster der Stundenauswertung: ISO-Kalenderwoche (Mo–So), Kalendermonat, Kalenderquartal. */
enum class GoalTimePeriodGranularity(val fileName: String) {
    WEEK("woche"),
    MONTH("monat"),
    QUARTER("quartal")
}
