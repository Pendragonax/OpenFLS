package de.vinz.openfls.domains.plannedServices.dto

/** Verweis einer erfassten Leistung auf den geplanten Termin, den sie übernommen hat. */
data class PlannedServiceServiceLinkDto(val serviceId: Long, val plannedServiceId: Long)
