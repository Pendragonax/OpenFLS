package de.vinz.openfls.domains.goalTimeEvaluations.service

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvMetric
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationCsvView
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalTimeEvaluationResponse
import de.vinz.openfls.domains.goalTimeEvaluations.dto.GoalsTimeEvaluationResponse
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class GoalTimeEvaluationCsvTest {

    private fun months(vararg first: Double) = List(12) { first.getOrElse(it) { 0.0 } }

    private fun goal(title: String, executed: List<Double>, approved: List<Double> = months(), left: List<Double> = months()) =
        GoalTimeEvaluationResponse(1, title, "", executed, executed, approved, approved, left, left)

    private val exact = GoalsTimeEvaluationResponse(
        assistancePlanId = 5, hourMode = AssistancePlanHourMode.EXACT,
        executedHours = months(1.30, 0.0, 2.0), summedExecutedHours = months(1.30, 1.30, 3.30),
        approvedHours = months(4.0, 4.0, 4.0), summedApprovedHours = months(4.0, 8.0, 12.0),
        approvedHoursLeft = months(2.30, 4.0, 2.0), summedApprovedHoursLeft = months(2.30, 6.30, 8.30),
        goalTimeEvaluations = listOf(goal("Kochen", months(0.45, 0.0, 1.0)))
    )

    private fun lines(view: GoalTimeEvaluationCsvView, metric: GoalTimeEvaluationCsvMetric, data: GoalsTimeEvaluationResponse = exact) =
        GoalTimeEvaluationCsv.format(data, view, metric).lines()

    @Test
    fun executed_hasHeaderPlanAndAllGoalsWithMonthTotal() {
        val lines = lines(GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.EXECUTED)

        assertThat(lines[0]).isEqualTo("Kennzahl;Name;Jan;Feb;Mär;Apr;Mai;Jun;Jul;Aug;Sep;Okt;Nov;Dez;Summe")
        assertThat(lines[1]).isEqualTo("Geleistet;Hilfeplan;1:30;;2:00;;;;;;;;;;3:30")
        assertThat(lines[2]).isEqualTo("Geleistet;Ziel: Kochen;0:45;;1:00;;;;;;;;;;1:45")
        assertThat(lines).hasSize(3)
    }

    @Test
    fun approved_hidesGoalsWithoutOwnHours() {
        val lines = lines(GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.APPROVED)

        assertThat(lines).hasSize(2)
        assertThat(lines[1]).startsWith("Genehmigt;Hilfeplan;4:00;4:00;4:00;")
    }

    @Test
    fun summed_hasNoTotalColumn() {
        val lines = lines(GoalTimeEvaluationCsvView.SUMMED, GoalTimeEvaluationCsvMetric.EXECUTED)

        assertThat(lines[0]).endsWith(";Dez")
        assertThat(lines[1]).isEqualTo("Geleistet;Hilfeplan;1:30;1:30;3:30;;;;;;;;;")
    }

    @Test
    fun left_showsNegativeValuesWithMinus() {
        val data = exact.copy(approvedHoursLeft = months(-1.15, 2.0))

        assertThat(lines(GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.LEFT, data)[1]).startsWith("Übrig;Hilfeplan;-1:15;2:00;")
    }

    @Test
    fun all_listsThreeBlocksInOrder() {
        val lines = lines(GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.ALL)

        assertThat(lines.drop(1).map { it.substringBefore(";") }).containsExactly("Geleistet", "Geleistet", "Genehmigt", "Übrig")
    }

    @Test
    fun corridor_usesTheThreeCorridorRowsAndOnlyOneExecutedRow() {
        val corridor = exact.copy(
            hourMode = AssistancePlanHourMode.CORRIDOR,
            corridorAssistancePlanEvaluations = listOf(
                goal("Untergrenze", months(1.0), months(10.0)), goal("Obergrenze", months(1.0), months(20.0)), goal("Durchschnitt", months(1.0), months(15.0))
            )
        )

        val executed = lines(GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.EXECUTED, corridor)
        val approved = lines(GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.APPROVED, corridor)

        assertThat(executed[1]).startsWith("Geleistet;Hilfeplan;1:00;")
        assertThat(approved.drop(1).map { it.split(";")[1] }).containsExactly("Untergrenze", "Obergrenze", "Durchschnitt")
    }

    @Test
    fun namesWithSemicolonOrQuotesAreQuoted() {
        val data = exact.copy(goalTimeEvaluations = listOf(goal("A;\"B\"", months(1.0))))

        assertThat(lines(GoalTimeEvaluationCsvView.MONTH, GoalTimeEvaluationCsvMetric.EXECUTED, data)[2]).startsWith("Geleistet;\"Ziel: A;\"\"B\"\"\";1:00;")
    }
}
