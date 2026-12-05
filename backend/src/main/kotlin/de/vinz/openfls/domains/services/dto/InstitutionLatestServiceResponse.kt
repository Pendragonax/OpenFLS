package de.vinz.openfls.domains.services.dto

import java.time.LocalDateTime

/**
 * Kompakte Zeile der letzten Leistungen im Bereichs-Hub. Bewusst ohne Inhalt der
 * Dokumentation: Der Hub zeigt nur, wann wer mit wem wie lange gearbeitet hat.
 */
data class InstitutionLatestServiceResponse(
    val id: Long,
    val start: LocalDateTime,
    val minutes: Int,
    val title: String,
    val clientId: Long,
    val clientFirstname: String,
    val clientLastname: String,
    val employeeId: Long,
    val employeeFirstname: String,
    val employeeLastname: String
)
