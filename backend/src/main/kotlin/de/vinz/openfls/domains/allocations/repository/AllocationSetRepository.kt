package de.vinz.openfls.domains.allocations.repository

import de.vinz.openfls.domains.allocations.entity.AllocationSet
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.CrudRepository
import org.springframework.data.repository.query.Param

interface AllocationSetRepository : CrudRepository<AllocationSet, Long> {

    @Query(
        """
        SELECT DISTINCT s FROM AllocationSet s
        LEFT JOIN FETCH s.shares
        WHERE s.assistancePlanId IN :assistancePlanIds
        ORDER BY s.validFrom ASC
        """
    )
    fun findAllByAssistancePlanIds(@Param("assistancePlanIds") assistancePlanIds: List<Long>): List<AllocationSet>

    @Query(
        """
        SELECT DISTINCT s.assistancePlanId FROM AllocationSet s
        JOIN s.shares sh
        WHERE sh.employeeId = :employeeId
        """
    )
    fun findAssistancePlanIdsByEmployeeId(@Param("employeeId") employeeId: Long): List<Long>
}
