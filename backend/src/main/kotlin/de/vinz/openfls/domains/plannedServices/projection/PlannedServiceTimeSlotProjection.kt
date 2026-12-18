package de.vinz.openfls.domains.plannedServices.projection

import java.time.LocalDateTime

interface PlannedServiceTimeSlotProjection {
    val id: Long
    val start: LocalDateTime
    val end: LocalDateTime
}
