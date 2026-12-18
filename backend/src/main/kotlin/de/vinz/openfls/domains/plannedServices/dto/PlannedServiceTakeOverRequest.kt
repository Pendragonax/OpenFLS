package de.vinz.openfls.domains.plannedServices.dto

import de.vinz.openfls.domains.services.dto.IdReferenceRequest
import jakarta.validation.constraints.Size
import java.time.LocalDateTime

/**
 * Die erfasste Leistung, die einen geplanten Termin übernimmt. Klient:in, Bereich und Hilfeplan stammen aus dem Termin, die
 * dokumentierende Person ist die angemeldete. Alles andere darf gegenüber der Planung abweichen.
 */
data class PlannedServiceTakeOverRequest(
    val start: LocalDateTime = LocalDateTime.now(),
    val end: LocalDateTime = LocalDateTime.now(),

    @field:Size(max = 64)
    val title: String = "",

    @field:Size(max = 1024)
    val content: String = "",

    val unfinished: Boolean = false,
    val groupService: Boolean = false,
    val hourTypeId: Long = 0,
    val goals: List<IdReferenceRequest> = emptyList(),
    val categorys: List<IdReferenceRequest> = emptyList()
)
