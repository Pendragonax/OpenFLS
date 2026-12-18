package de.vinz.openfls.domains.plannedServices.repository

import de.vinz.openfls.domains.plannedServices.entity.PlannedServiceSeries
import org.springframework.data.repository.CrudRepository

interface PlannedServiceSeriesRepository : CrudRepository<PlannedServiceSeries, Long>
