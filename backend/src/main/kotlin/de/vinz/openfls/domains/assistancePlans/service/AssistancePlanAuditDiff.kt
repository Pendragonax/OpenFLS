package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditAction
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanAuditSubject
import de.vinz.openfls.domains.goals.entity.Goal

/** Stunden einer Zeile (Plan oder Ziel). `id` 0 = noch nicht gespeichert, gilt als neu. */
data class HourSnapshot(val id: Long, val hourTypeTitle: String, val weeklyMinutes: Int)

data class GoalSnapshot(val id: Long, val title: String, val description: String, val institutionName: String?, val hours: List<HourSnapshot>)

data class PlanSnapshot(
    val start: String,
    val end: String,
    val institutionName: String,
    val sponsorName: String,
    val hourCorridorTitle: String?,
    val hours: List<HourSnapshot>,
    val goals: List<GoalSnapshot>
)

/** Eine geänderte Angabe, noch ohne Zeitpunkt und Person. */
data class AuditEntry(
    val action: AssistancePlanAuditAction,
    val subject: AssistancePlanAuditSubject,
    val subjectLabel: String? = null,
    val field: String? = null,
    val before: String? = null,
    val after: String? = null
)

/**
 * Vergleicht zwei Zustände eines Hilfeplans (oder eines Ziels) und liefert die Unterschiede als Einträge.
 * Reine Logik ohne Datenbankzugriff; Zeilen werden über ihre Id zugeordnet, Zeilen ohne Id gelten als neu.
 */
object AssistancePlanAuditDiff {

    fun snapshotOf(plan: AssistancePlan) = PlanSnapshot(
        start = plan.start.toString(),
        end = plan.end.toString(),
        institutionName = plan.institution?.name.orEmpty(),
        sponsorName = plan.sponsor?.name.orEmpty(),
        hourCorridorTitle = plan.hourCorridor?.title,
        hours = plan.hours.sortedBy { it.id }.map { HourSnapshot(it.id, it.hourType?.title.orEmpty(), it.weeklyMinutes) },
        goals = plan.goals.sortedBy { it.id }.map { snapshotOf(it) }
    )

    fun snapshotOf(goal: Goal) = GoalSnapshot(
        id = goal.id,
        title = goal.title,
        description = goal.description,
        institutionName = goal.institution?.name,
        hours = goal.hours.sortedBy { it.id }.map { HourSnapshot(it.id, it.hourType?.title.orEmpty(), it.weeklyMinutes) }
    )

    fun created(after: PlanSnapshot): List<AuditEntry> =
        listOf(AuditEntry(AssistancePlanAuditAction.CREATE, AssistancePlanAuditSubject.PLAN, after = "${after.start} – ${after.end}")) +
            diffHours(emptyList(), after.hours, AssistancePlanAuditSubject.PLAN_HOUR, null) +
            after.goals.flatMap { goalCreated(it) }

    fun deleted(before: PlanSnapshot): List<AuditEntry> =
        listOf(AuditEntry(AssistancePlanAuditAction.DELETE, AssistancePlanAuditSubject.PLAN, before = "${before.start} – ${before.end}"))

    fun updated(before: PlanSnapshot, after: PlanSnapshot): List<AuditEntry> {
        val entries = mutableListOf<AuditEntry>()
        fun plan(field: String, old: String?, new: String?) {
            if (old != new) entries += AuditEntry(AssistancePlanAuditAction.UPDATE, AssistancePlanAuditSubject.PLAN, field = field, before = old, after = new)
        }
        plan("START", before.start, after.start)
        plan("END", before.end, after.end)
        plan("INSTITUTION", before.institutionName, after.institutionName)
        plan("SPONSOR", before.sponsorName, after.sponsorName)
        plan("HOUR_CORRIDOR", before.hourCorridorTitle, after.hourCorridorTitle)
        entries += diffHours(before.hours, after.hours, AssistancePlanAuditSubject.PLAN_HOUR, null)

        val beforeGoals = before.goals.associateBy { it.id }
        after.goals.forEach { goal ->
            val old = beforeGoals[goal.id]
            if (goal.id == 0L || old == null) entries += goalCreated(goal) else entries += goalUpdated(old, goal)
        }
        val keptIds = after.goals.map { it.id }.toSet()
        before.goals.filter { it.id !in keptIds }.forEach { entries += goalDeleted(it) }
        return entries
    }

    fun goalCreated(after: GoalSnapshot): List<AuditEntry> =
        listOf(AuditEntry(AssistancePlanAuditAction.CREATE, AssistancePlanAuditSubject.GOAL, subjectLabel = after.title)) +
            diffHours(emptyList(), after.hours, AssistancePlanAuditSubject.GOAL_HOUR, after.title)

    fun goalDeleted(before: GoalSnapshot): List<AuditEntry> =
        listOf(AuditEntry(AssistancePlanAuditAction.DELETE, AssistancePlanAuditSubject.GOAL, subjectLabel = before.title))

    fun goalUpdated(before: GoalSnapshot, after: GoalSnapshot): List<AuditEntry> {
        val entries = mutableListOf<AuditEntry>()
        fun goal(field: String, old: String?, new: String?) {
            if (old != new) entries += AuditEntry(AssistancePlanAuditAction.UPDATE, AssistancePlanAuditSubject.GOAL, subjectLabel = after.title, field = field, before = old, after = new)
        }
        goal("TITLE", before.title, after.title)
        goal("DESCRIPTION", before.description, after.description)
        goal("INSTITUTION", before.institutionName, after.institutionName)
        entries += diffHours(before.hours, after.hours, AssistancePlanAuditSubject.GOAL_HOUR, after.title)
        return entries
    }

    private fun diffHours(before: List<HourSnapshot>, after: List<HourSnapshot>, subject: AssistancePlanAuditSubject, goalTitle: String?): List<AuditEntry> {
        val entries = mutableListOf<AuditEntry>()
        val label = { hour: HourSnapshot -> listOfNotNull(goalTitle, hour.hourTypeTitle).joinToString(": ") }
        val beforeById = before.associateBy { it.id }
        after.forEach { hour ->
            val old = beforeById[hour.id]
            if (hour.id == 0L || old == null) {
                entries += AuditEntry(AssistancePlanAuditAction.CREATE, subject, label(hour), after = formatMinutes(hour.weeklyMinutes))
            } else {
                if (old.hourTypeTitle != hour.hourTypeTitle) {
                    entries += AuditEntry(AssistancePlanAuditAction.UPDATE, subject, label(hour), "HOUR_TYPE", old.hourTypeTitle, hour.hourTypeTitle)
                }
                if (old.weeklyMinutes != hour.weeklyMinutes) {
                    entries += AuditEntry(AssistancePlanAuditAction.UPDATE, subject, label(hour), "WEEKLY_MINUTES", formatMinutes(old.weeklyMinutes), formatMinutes(hour.weeklyMinutes))
                }
            }
        }
        val keptIds = after.map { it.id }.toSet()
        before.filter { it.id !in keptIds }.forEach {
            entries += AuditEntry(AssistancePlanAuditAction.DELETE, subject, label(it), before = formatMinutes(it.weeklyMinutes))
        }
        return entries
    }

    private fun formatMinutes(minutes: Int) = "${minutes / 60}:${(minutes % 60).toString().padStart(2, '0')} h"
}
