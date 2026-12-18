package de.vinz.openfls.domains.plannedServices.dto

/** Vorbelegung der Leistungsmaske. `hourTypeReset`: Der geplante Stundentyp gilt im Hilfeplan nicht mehr und wurde geleert. */
data class PlannedServiceTakeOverPrefillResponse(
    val plannedService: PlannedServiceResponse,
    val hourTypeReset: Boolean
)
