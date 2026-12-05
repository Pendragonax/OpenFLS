package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditAction.CREATE
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditAction.DELETE
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditAction.UPDATE
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditSubject.GOAL
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditSubject.GOAL_HOUR
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditSubject.PLAN
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditSubject.PLAN_HOUR
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class AssistancePlanAuditDiffTest {

    private fun goal(id: Long, title: String = "Kochen", description: String = "", institution: String? = null, vararg hours: HourSnapshot) =
        GoalSnapshot(id, title, description, institution, hours.toList())

    private fun plan(
        start: String = "2026-01-01", end: String = "2026-12-31", institution: String = "Nord", sponsor: String = "Jugendamt",
        corridor: String? = null, hours: List<HourSnapshot> = emptyList(), goals: List<GoalSnapshot> = emptyList()
    ) = PlanSnapshot(start, end, institution, sponsor, corridor, hours, goals)

    @Test
    fun unchangedPlan_hasNoEntries() {
        val snapshot = plan(hours = listOf(HourSnapshot(1, "Fachleistung", 300)), goals = listOf(goal(7, hours = arrayOf(HourSnapshot(2, "Fachleistung", 60)))))

        assertThat(AssistancePlanAuditDiff.updated(snapshot, snapshot)).isEmpty()
    }

    @Test
    fun changedPlanFields_areListedWithBeforeAndAfter() {
        val entries = AssistancePlanAuditDiff.updated(
            plan(),
            plan(end = "2027-03-31", institution = "Süd", sponsor = "Jobcenter", corridor = "Korridor A")
        )

        assertThat(entries.map { it.field }).containsExactly("END", "INSTITUTION", "SPONSOR", "HOUR_CORRIDOR")
        assertThat(entries.first()).isEqualTo(AuditEntry(UPDATE, PLAN, field = "END", before = "2026-12-31", after = "2027-03-31"))
    }

    @Test
    fun changedWeeklyMinutes_areFormattedAsHoursAndMinutes() {
        val entries = AssistancePlanAuditDiff.updated(
            plan(hours = listOf(HourSnapshot(1, "Fachleistung", 300))),
            plan(hours = listOf(HourSnapshot(1, "Fachleistung", 330)))
        )

        assertThat(entries).containsExactly(AuditEntry(UPDATE, PLAN_HOUR, "Fachleistung", "WEEKLY_MINUTES", "5:00 h", "5:30 h"))
    }

    @Test
    fun addedAndRemovedHours_areCreateAndDelete() {
        val entries = AssistancePlanAuditDiff.updated(
            plan(hours = listOf(HourSnapshot(1, "Fachleistung", 60))),
            plan(hours = listOf(HourSnapshot(0, "Assistenz", 90)))
        )

        assertThat(entries).containsExactly(
            AuditEntry(CREATE, PLAN_HOUR, "Assistenz", after = "1:30 h"),
            AuditEntry(DELETE, PLAN_HOUR, "Fachleistung", before = "1:00 h")
        )
    }

    @Test
    fun goals_areMatchedById_newOnesWithoutIdAreCreated() {
        val entries = AssistancePlanAuditDiff.updated(
            plan(goals = listOf(goal(7, "Kochen"), goal(8, "Alt"))),
            plan(goals = listOf(goal(7, "Kochen lernen"), goal(0, "Neu"), goal(0, "Noch ein Neues")))
        )

        assertThat(entries).containsExactly(
            AuditEntry(UPDATE, GOAL, "Kochen lernen", "TITLE", "Kochen", "Kochen lernen"),
            AuditEntry(CREATE, GOAL, "Neu"),
            AuditEntry(CREATE, GOAL, "Noch ein Neues"),
            AuditEntry(DELETE, GOAL, "Alt")
        )
    }

    @Test
    fun goalHours_carryTheGoalTitleInTheLabel() {
        val entries = AssistancePlanAuditDiff.goalUpdated(
            goal(7, hours = arrayOf(HourSnapshot(2, "Fachleistung", 60))),
            goal(7, hours = arrayOf(HourSnapshot(2, "Fachleistung", 90)))
        )

        assertThat(entries).containsExactly(AuditEntry(UPDATE, GOAL_HOUR, "Kochen: Fachleistung", "WEEKLY_MINUTES", "1:00 h", "1:30 h"))
    }

    @Test
    fun createdPlan_listsPlanHoursAndGoals() {
        val entries = AssistancePlanAuditDiff.created(
            plan(hours = listOf(HourSnapshot(1, "Fachleistung", 300)), goals = listOf(goal(7, hours = arrayOf(HourSnapshot(2, "Assistenz", 60)))))
        )

        assertThat(entries.map { it.action to it.subject }).containsExactly(CREATE to PLAN, CREATE to PLAN_HOUR, CREATE to GOAL, CREATE to GOAL_HOUR)
        assertThat(entries.first().after).isEqualTo("2026-01-01 – 2026-12-31")
    }

    @Test
    fun deletedPlan_isOneEntry() {
        assertThat(AssistancePlanAuditDiff.deleted(plan())).containsExactly(AuditEntry(DELETE, PLAN, before = "2026-01-01 – 2026-12-31"))
    }
}
