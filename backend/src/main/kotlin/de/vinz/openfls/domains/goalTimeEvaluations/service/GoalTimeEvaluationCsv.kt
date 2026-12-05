package de.vinz.openfls.domains.goalTimeEvaluations.service

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvMetric
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvView
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationResponse
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalsTimeEvaluationResponse
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * CSV der Stundentabelle eines Hilfeplans: je Kennzahl (bei „Alle“ drei Blöcke) Hilfeplan und Ziele als Zeilen,
 * Monate als Spalten, Summenspalte nur pro Monat. Dauer als h:mm (Minuten, nicht als Dezimalzahl), negative Werte
 * (überschritten) mit Minus, 0 als leere Zelle. Ziele ohne eigene Stunden erscheinen nur unter „Geleistet“.
 */
object GoalTimeEvaluationCsv {

    private val months = listOf("Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez")

    private enum class Block(val title: String) { EXECUTED("Geleistet"), APPROVED("Genehmigt"), LEFT("Übrig") }

    private class Row(val label: String, val executed: List<Int>, val approved: List<Int>, val left: List<Int>) {
        fun values(block: Block) = when (block) {
            Block.EXECUTED -> executed
            Block.APPROVED -> approved
            Block.LEFT -> left
        }

        fun hasOwnHours() = approved.any { it != 0 }
    }

    fun format(
        evaluation: GoalsTimeEvaluationResponse,
        view: GoalTimeEvaluationCsvView,
        metric: GoalTimeEvaluationCsvMetric
    ): String {
        val summed = view == GoalTimeEvaluationCsvView.SUMMED
        val corridor = evaluation.hourMode == AssistancePlanHourMode.CORRIDOR
        val plan = if (corridor) evaluation.corridorAssistancePlanEvaluations.map { rowOf(it, it.title, summed) }
        else listOf(
            Row(
                "Hilfeplan",
                minutes(if (summed) evaluation.summedExecutedHours else evaluation.executedHours),
                minutes(if (summed) evaluation.summedApprovedHours else evaluation.approvedHours),
                minutes(if (summed) evaluation.summedApprovedHoursLeft else evaluation.approvedHoursLeft)
            )
        )
        val goals = evaluation.goalTimeEvaluations.map { rowOf(it, it.title, summed) }
        val blocks = when (metric) {
            GoalTimeEvaluationCsvMetric.EXECUTED -> listOf(Block.EXECUTED)
            GoalTimeEvaluationCsvMetric.APPROVED -> listOf(Block.APPROVED)
            GoalTimeEvaluationCsvMetric.LEFT -> listOf(Block.LEFT)
            GoalTimeEvaluationCsvMetric.ALL -> Block.entries
        }

        val header = listOf("Kennzahl", "Name") + months + if (summed) emptyList() else listOf("Summe")
        val lines = blocks.flatMap { block ->
            val planRows = if (corridor && block == Block.EXECUTED) plan.take(1).map { Row("Hilfeplan", it.executed, it.approved, it.left) } else plan
            val goalRows = (if (block == Block.EXECUTED) goals else goals.filter { it.hasOwnHours() }).map {
                Row("Ziel: ${it.label}", it.executed, it.approved, it.left)
            }
            (planRows + goalRows).map { row ->
                val values = row.values(block)
                listOf(block.title, row.label) + values.map(::value) + if (summed) emptyList() else listOf(value(values.sum()))
            }
        }
        return (listOf(header) + lines).joinToString("\n") { line -> line.joinToString(";") { cell(it) } }
    }

    private fun rowOf(row: GoalTimeEvaluationResponse, label: String, summed: Boolean) = Row(
        label,
        minutes(if (summed) row.summedExecutedHours else row.executedHours),
        minutes(if (summed) row.summedApprovedHours else row.approvedHours),
        minutes(if (summed) row.summedApprovedHoursLeft else row.approvedHoursLeft)
    )

    /** Zeit-Doubles (1,30 = 1 h 30) als Minuten. */
    private fun minutes(values: List<Double>): List<Int> = values.map { value ->
        val hours = abs(value).toInt()
        (if (value < 0) -1 else 1) * (hours * 60 + ((abs(value) - hours) * 100).roundToInt())
    }

    private fun value(minutes: Int): String =
        if (minutes == 0) "" else "${if (minutes < 0) "-" else ""}${abs(minutes) / 60}:${(abs(minutes) % 60).toString().padStart(2, '0')}"

    private fun cell(text: String): String =
        if (text.any { it == '"' || it == ';' || it == '\n' || it == '\r' }) "\"${text.replace("\"", "\"\"")}\"" else text
}
