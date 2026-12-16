package de.vinz.openfls.domains.allocations.service

import de.vinz.openfls.domains.allocations.entity.AllocationSet

/** Überträgt die gespeicherten Stände in die Eingaben der Rechenregeln (nur innerhalb der Services). */
internal fun List<AllocationSet>.toInputsByPlanId(): Map<Long, List<AllocationCalculation.SetInput>> =
    groupBy { it.assistancePlanId }.mapValues { (_, sets) ->
        sets.map { set -> AllocationCalculation.SetInput(set.validFrom, set.shares.associate { it.employeeId to it.percent }) }
            .sortedBy { it.validFrom }
    }
