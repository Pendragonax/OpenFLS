package de.vinz.openfls.domains.institutions.dto

/**
 * Auslastung einer Fachkraft für den laufenden Monat und das laufende Jahr. Stunden
 * stehen wie in der Kontingent-Auswertung als Zeit-Doubles (h,mm).
 */
data class InstitutionContingentRowResponse(
    val employeeId: Long,
    val firstName: String,
    val lastName: String,
    val contingentHoursYear: Double,
    val executedHoursYear: Double,
    val missingHoursYear: Double,
    val executedPercentYear: Double,
    val contingentHoursMonth: Double,
    val executedHoursMonth: Double,
    val missingHoursMonth: Double,
    val executedPercentMonth: Double,
    val absenceDaysYear: Int,
    val absenceDaysMonth: Int,
    /** Soll bis heute in Minuten (Arbeitstage ohne Abwesenheit), vom Monatsanfang bzw. 1. Januar. */
    val expectedMinutesMonth: Int,
    val expectedMinutesYear: Int
)
