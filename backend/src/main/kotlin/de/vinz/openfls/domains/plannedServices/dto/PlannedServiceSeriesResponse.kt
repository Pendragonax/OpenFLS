package de.vinz.openfls.domains.plannedServices.dto

data class PlannedServiceSeriesResponse(
    val seriesId: Long,
    val plannedServices: List<PlannedServiceResponse>
)
