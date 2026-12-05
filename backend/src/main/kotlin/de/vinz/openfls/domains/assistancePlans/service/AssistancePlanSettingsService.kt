package de.vinz.openfls.domains.assistancePlans.service

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsResponse
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsUpdateRequest
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsUpdateResult
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanSettings
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanSettingsAuditLog
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanSettingsAuditLogRepository
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanSettingsRepository
import org.springframework.data.repository.findByIdOrNull
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.time.Clock
import java.time.LocalDateTime

@Service
class AssistancePlanSettingsService(
    private val settingsRepository: AssistancePlanSettingsRepository,
    private val auditLogRepository: AssistancePlanSettingsAuditLogRepository,
    private val clock: Clock
) {

    @Transactional(readOnly = true)
    fun get(): AssistancePlanSettingsResponse = toResponse(settingsRepository.findByIdOrNull(AssistancePlanSettings.SINGLETON_ID))

    @Transactional
    fun update(request: AssistancePlanSettingsUpdateRequest): AssistancePlanSettingsUpdateResult {
        if (request.endCriticalDays >= request.endWarningDays) {
            return AssistancePlanSettingsUpdateResult.InvalidRange(
                "critical days must be less than warning days"
            )
        }
        if (request.serviceStaleCriticalDays <= request.serviceStaleWarningDays) {
            return AssistancePlanSettingsUpdateResult.InvalidRange(
                "stale critical days must be greater than stale warning days"
            )
        }
        if (request.weeklyOverviewWeeks !in AssistancePlanSettings.MIN_WEEKLY_OVERVIEW_WEEKS..AssistancePlanSettings.MAX_WEEKLY_OVERVIEW_WEEKS) {
            return AssistancePlanSettingsUpdateResult.InvalidRange(
                "weekly overview weeks must be between ${AssistancePlanSettings.MIN_WEEKLY_OVERVIEW_WEEKS} and ${AssistancePlanSettings.MAX_WEEKLY_OVERVIEW_WEEKS}"
            )
        }

        if (request.crisisPlanReviewDays !in AssistancePlanSettings.MIN_CRISIS_PLAN_REVIEW_DAYS..AssistancePlanSettings.MAX_CRISIS_PLAN_REVIEW_DAYS) {
            return AssistancePlanSettingsUpdateResult.InvalidRange(
                "crisis plan review days must be between ${AssistancePlanSettings.MIN_CRISIS_PLAN_REVIEW_DAYS} and ${AssistancePlanSettings.MAX_CRISIS_PLAN_REVIEW_DAYS}"
            )
        }

        val entity = settingsRepository.findByIdOrNull(AssistancePlanSettings.SINGLETON_ID) ?: AssistancePlanSettings()
        val before = toResponse(entity)
        entity.endWarningDays = request.endWarningDays
        entity.endCriticalDays = request.endCriticalDays
        entity.serviceStaleWarningDays = request.serviceStaleWarningDays
        entity.serviceStaleCriticalDays = request.serviceStaleCriticalDays
        entity.weeklyOverviewWeeks = request.weeklyOverviewWeeks
        entity.crisisPlanReviewDays = request.crisisPlanReviewDays
        settingsRepository.save(entity)
        writeAudit(before, toResponse(entity))
        return AssistancePlanSettingsUpdateResult.Success(toResponse(entity))
    }

    private fun toResponse(entity: AssistancePlanSettings?) = AssistancePlanSettingsResponse(
        endWarningDays = entity?.endWarningDays ?: AssistancePlanSettings.DEFAULT_END_WARNING_DAYS,
        endCriticalDays = entity?.endCriticalDays ?: AssistancePlanSettings.DEFAULT_END_CRITICAL_DAYS,
        serviceStaleWarningDays = entity?.serviceStaleWarningDays ?: AssistancePlanSettings.DEFAULT_SERVICE_STALE_WARNING_DAYS,
        serviceStaleCriticalDays = entity?.serviceStaleCriticalDays ?: AssistancePlanSettings.DEFAULT_SERVICE_STALE_CRITICAL_DAYS,
        weeklyOverviewWeeks = entity?.weeklyOverviewWeeks ?: AssistancePlanSettings.DEFAULT_WEEKLY_OVERVIEW_WEEKS,
        crisisPlanReviewDays = entity?.crisisPlanReviewDays ?: AssistancePlanSettings.DEFAULT_CRISIS_PLAN_REVIEW_DAYS
    )

    private fun writeAudit(before: AssistancePlanSettingsResponse, after: AssistancePlanSettingsResponse) {
        val authentication = SecurityContextHolder.getContext().authentication
        val actor = authentication?.takeIf { it.isAuthenticated && it.name != "anonymousUser" }?.name ?: "system"
        auditLogRepository.save(
            AssistancePlanSettingsAuditLog(
                changedAt = LocalDateTime.now(clock),
                actor = actor,
                beforeEndWarningDays = before.endWarningDays,
                afterEndWarningDays = after.endWarningDays,
                beforeEndCriticalDays = before.endCriticalDays,
                afterEndCriticalDays = after.endCriticalDays,
                beforeServiceStaleWarningDays = before.serviceStaleWarningDays,
                afterServiceStaleWarningDays = after.serviceStaleWarningDays,
                beforeServiceStaleCriticalDays = before.serviceStaleCriticalDays,
                afterServiceStaleCriticalDays = after.serviceStaleCriticalDays,
                beforeWeeklyOverviewWeeks = before.weeklyOverviewWeeks,
                afterWeeklyOverviewWeeks = after.weeklyOverviewWeeks,
                beforeCrisisPlanReviewDays = before.crisisPlanReviewDays,
                afterCrisisPlanReviewDays = after.crisisPlanReviewDays
            )
        )
    }
}
