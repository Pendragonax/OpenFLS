package de.vinz.openfls.domains.plannedServices.dto

/** `skippedTakenOver`: Termine im Geltungsbereich, die schon übernommen wurden und deshalb unberührt blieben. */
data class PlannedServiceScopeResponse(val affected: Int, val skippedTakenOver: Int)
