package de.vinz.openfls.domains.goalTimeEvaluations.dto

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import java.time.LocalDate

/**
 * Stundenauswertung eines Hilfeplans je Zeitraum (Woche, Monat oder Quartal), alle Werte in ganzen Minuten.
 * Die Werte jeder Zeile stehen in der Reihenfolge von [periods].
 */
data class GoalTimePeriodsResponse(
    val assistancePlanId: Long,
    val hourMode: AssistancePlanHourMode,
    val granularity: GoalTimePeriodGranularity,
    val periods: List<GoalTimePeriodDto>,

    /** Exakt: eine Zeile „Hilfeplan“; Korridor: Untergrenze, Obergrenze, Durchschnitt. */
    val plan: List<GoalTimePeriodRowDto>,
    val goals: List<GoalTimePeriodRowDto>
)

/** Voller Zeitraum (nicht auf den Plan gekürzt); angebrochene Zeiträume erkennt, wer ihn mit dem Plan vergleicht. */
data class GoalTimePeriodDto(
    val from: LocalDate,
    val till: LocalDate
)

data class GoalTimePeriodRowDto(
    val title: String,
    val executedMinutes: List<Int>,
    val summedExecutedMinutes: List<Int>,
    val approvedMinutes: List<Int>,
    val summedApprovedMinutes: List<Int>,
    /** Genehmigt minus geleistet; negativ = überschritten. */
    val leftMinutes: List<Int>,
    val summedLeftMinutes: List<Int>
)
