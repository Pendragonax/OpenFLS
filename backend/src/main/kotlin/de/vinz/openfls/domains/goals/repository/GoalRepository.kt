package de.vinz.openfls.domains.goals.repository

import de.vinz.openfls.domains.goals.dto.GoalDto
import de.vinz.openfls.domains.goals.entity.Goal
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.CrudRepository
import org.springframework.data.repository.query.Param

interface GoalRepository: CrudRepository<Goal, Long> {
    @Query("SELECT u FROM Goal u WHERE u.assistancePlan.id = :assistancePlanId")
    fun findByAssistancePlanId(@Param("assistancePlanId") assistancePlanId: Long): List<Goal>

    @Query("SELECT new de.vinz.openfls.domains.goals.dto.GoalDto(g.id, g.title) FROM Goal g WHERE g.assistancePlan.id = :assistancePlanId ORDER BY g.id")
    fun findGoalDtosByAssistancePlanId(@Param("assistancePlanId") assistancePlanId: Long): List<GoalDto>

    @Query("SELECT count(g) FROM Goal g WHERE g.institution.id = :institutionId")
    fun countByInstitutionId(@Param("institutionId") institutionId: Long): Long

    @Query("SELECT count(h) FROM GoalHour h WHERE h.hourType.id = :hourTypeId")
    fun countHoursByHourTypeId(@Param("hourTypeId") hourTypeId: Long): Long
}
