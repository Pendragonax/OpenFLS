package de.vinz.openfls.domains.clients.dto

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHourMode
import java.time.LocalDate

/**
 * Hochrechnung der dokumentierten Stunden bis zum Ende des Zeitraums in zwei Szenarien:
 * [longTerm] = Tempo der gesamten bisherigen Zeit (höchstens 12 Monate), [recent] = Tempo der letzten 3 Monate.
 * [recent] fehlt, wenn es auf denselben Wochen beruht wie [longTerm]. Ohne [ClientProjectionAvailability.AVAILABLE]
 * sind alle Werte leer.
 */
data class ClientProjectionResponse(
    val availability: ClientProjectionAvailability,
    val period: ClientProjectionPeriod,
    val rangeStart: LocalDate?,
    val rangeEnd: LocalDate?,
    val today: LocalDate,
    val hourMode: AssistancePlanHourMode?,
    val longTerm: ClientProjectionScenarioResponse?,
    val recent: ClientProjectionScenarioResponse?,
    val sollEndFromMinutes: Int?,
    val sollEndTillMinutes: Int?,
    val points: List<ClientProjectionPointResponse>
)
