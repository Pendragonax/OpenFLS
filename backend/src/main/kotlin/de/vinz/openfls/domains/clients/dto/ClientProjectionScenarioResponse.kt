package de.vinz.openfls.domains.clients.dto

/** Hochrechnung bei einem bestimmten Tempo (Durchschnitt pro Woche über [paceWeeks] abgeschlossene Wochen). */
data class ClientProjectionScenarioResponse(
    val paceWeeklyMinutes: Int,
    val paceWeeks: Int,
    val outlook: ClientProjectionOutlook,
    /** Abstand des Endstands zur nächsten Grenze: negativ = darunter, positiv = darüber, 0 = innerhalb. */
    val differenceMinutes: Int,
    val projectedEndMinutes: Int
)
