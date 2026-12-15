package de.vinz.openfls.domains.goals.dto

sealed class GoalDeleteResult {
    data class Success(val response: GoalResponse) : GoalDeleteResult()
    data object NotFound : GoalDeleteResult()

    /** Das Ziel hat noch Leistungen oder Evaluationen und kann nicht gelöscht werden. */
    data class InUse(val serviceCount: Long, val evaluationCount: Long) : GoalDeleteResult()
}
