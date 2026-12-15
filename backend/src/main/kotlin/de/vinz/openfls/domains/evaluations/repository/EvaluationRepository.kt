package de.vinz.openfls.domains.evaluations.repository

import de.vinz.openfls.domains.evaluations.entity.Evaluation
import de.vinz.openfls.domains.evaluations.dto.GoalEvaluationDto
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.CrudRepository
import org.springframework.data.repository.query.Param

interface EvaluationRepository : CrudRepository<Evaluation, Long> {

    fun findAllByGoalIdIn(ids: List<Long>): List<Evaluation>

    fun countByGoalId(goalId: Long): Long

    @Query("SELECT new de.vinz.openfls.domains.evaluations.dto.GoalEvaluationDto(e.goal.id, e.date) FROM Evaluation e WHERE e.goal.id IN :goalIds ORDER BY e.date DESC, e.id DESC")
    fun findGoalEvaluationDtosByGoalIds(@Param("goalIds") goalIds: List<Long>): List<GoalEvaluationDto>

    @Query("SELECT count(e) FROM Evaluation e WHERE e.goal.assistancePlan.id = :assistancePlanId")
    fun countByAssistancePlanId(@Param("assistancePlanId") assistancePlanId: Long): Long
}
