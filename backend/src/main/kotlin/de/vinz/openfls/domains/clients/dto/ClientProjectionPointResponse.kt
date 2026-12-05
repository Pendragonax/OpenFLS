package de.vinz.openfls.domains.clients.dto

import java.time.LocalDate

/**
 * Ein Stützpunkt der Kurve (alle Werte kumuliert in Minuten ab Beginn des Zeitraums).
 * [istMinutes] gibt es bis heute, die projizierten Werte ab heute (am heutigen Tag beide);
 * [projectedRecentMinutes] fehlt, wenn es kein eigenes Szenario „letzte 3 Monate“ gibt.
 */
data class ClientProjectionPointResponse(
    val date: LocalDate,
    val sollFromMinutes: Int,
    val sollTillMinutes: Int,
    val istMinutes: Int?,
    val projectedLongTermMinutes: Int?,
    val projectedRecentMinutes: Int?
)
