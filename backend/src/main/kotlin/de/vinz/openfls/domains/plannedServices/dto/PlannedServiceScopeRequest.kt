package de.vinz.openfls.domains.plannedServices.dto

import de.vinz.openfls.domains.plannedServices.PlannedServiceScope

data class PlannedServiceScopeRequest(val scope: PlannedServiceScope = PlannedServiceScope.THIS)
