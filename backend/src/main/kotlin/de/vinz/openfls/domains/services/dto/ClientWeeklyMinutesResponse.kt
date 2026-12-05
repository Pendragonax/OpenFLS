package de.vinz.openfls.domains.services.dto

import java.time.LocalDate

/** Summe der dokumentierten Minuten einer Kalenderwoche (Montag bis Sonntag) für den Wochenverlauf. */
data class ClientWeeklyMinutesResponse(
    val weekStart: LocalDate,
    val minutes: Int
)
