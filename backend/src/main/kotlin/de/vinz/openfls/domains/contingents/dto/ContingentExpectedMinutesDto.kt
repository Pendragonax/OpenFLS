package de.vinz.openfls.domains.contingents.dto

/**
 * Erwartete Kontingentminuten einer Fachkraft vom Beginn des Monats bzw. Jahres bis zu einem Stichtag
 * (nur Arbeitstage, abzüglich Abwesenheitstage), im Gegensatz zum Kontingent des ganzen Monats und Jahres.
 */
data class ContingentExpectedMinutesDto(
    val employeeId: Long,
    val monthMinutes: Int,
    val yearMinutes: Int
)
