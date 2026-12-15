package de.vinz.openfls.domains.assistancePlans.dto

/** Aktivität je Ziel eines Hilfeplans; [serviceTotal] sind alle für die Person sichtbaren Leistungen des Plans. */
data class AssistancePlanGoalActivityResponse(
    val goals: List<AssistancePlanGoalActivityEntryResponse>,
    val serviceTotal: Long
)
