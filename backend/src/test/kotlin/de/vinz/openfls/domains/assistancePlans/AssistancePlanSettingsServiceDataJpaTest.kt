package de.vinz.openfls.domains.assistancePlans

import de.vinz.openfls.common.config.TimeConfiguration
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsUpdateRequest
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsUpdateResult
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanSettingsAuditLogRepository
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanSettingsService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import org.springframework.context.annotation.Import

@DataJpaTest
@Import(AssistancePlanSettingsService::class, TimeConfiguration::class)
class AssistancePlanSettingsServiceDataJpaTest {

    @Autowired
    lateinit var settingsService: AssistancePlanSettingsService

    @Autowired
    lateinit var auditLogRepository: AssistancePlanSettingsAuditLogRepository

    @Test
    fun get_withoutStoredRow_returnsDefaults() {
        val settings = settingsService.get()

        assertThat(settings.endWarningDays).isEqualTo(30)
        assertThat(settings.endCriticalDays).isEqualTo(7)
    }

    @Test
    fun update_validValues_persistsAndWritesAuditLog() {
        val result = settingsService.update(request(warning = 45, critical = 14))

        assertThat(result).isInstanceOf(AssistancePlanSettingsUpdateResult.Success::class.java)
        assertThat(settingsService.get().endWarningDays).isEqualTo(45)
        assertThat(settingsService.get().endCriticalDays).isEqualTo(14)
        val log = auditLogRepository.findAll().single()
        assertThat(log.beforeEndWarningDays).isEqualTo(30)
        assertThat(log.afterEndWarningDays).isEqualTo(45)
        assertThat(log.beforeEndCriticalDays).isEqualTo(7)
        assertThat(log.afterEndCriticalDays).isEqualTo(14)
    }

    @Test
    fun update_criticalNotBelowWarning_isRejectedWithoutChange() {
        val result = settingsService.update(request(warning = 10, critical = 10))

        assertThat(result).isInstanceOf(AssistancePlanSettingsUpdateResult.InvalidRange::class.java)
        assertThat(settingsService.get().endWarningDays).isEqualTo(30)
        assertThat(auditLogRepository.count()).isZero()
    }

    @Test
    fun update_staleAndWeeklySettings_arePersistedAndValidated() {
        val saved = settingsService.update(request(staleWarning = 10, staleCritical = 20, weeks = 8))
        assertThat(saved).isInstanceOf(AssistancePlanSettingsUpdateResult.Success::class.java)
        assertThat(settingsService.get().serviceStaleWarningDays).isEqualTo(10)
        assertThat(settingsService.get().serviceStaleCriticalDays).isEqualTo(20)
        assertThat(settingsService.get().weeklyOverviewWeeks).isEqualTo(8)
        assertThat(auditLogRepository.findAll().single().afterWeeklyOverviewWeeks).isEqualTo(8)

        listOf(
            request(staleWarning = 20, staleCritical = 20),
            request(staleWarning = 20, staleCritical = 10),
            request(weeks = 3),
            request(weeks = 27),
            request(crisisPlanReviewDays = 29),
            request(crisisPlanReviewDays = 731)
        ).forEach {
            assertThat(settingsService.update(it)).isInstanceOf(AssistancePlanSettingsUpdateResult.InvalidRange::class.java)
        }
        assertThat(settingsService.get().weeklyOverviewWeeks).isEqualTo(8)
    }

    private fun request(
        warning: Int = 30,
        critical: Int = 7,
        staleWarning: Int = 14,
        staleCritical: Int = 28,
        weeks: Int = 12,
        crisisPlanReviewDays: Int = 180
    ) = AssistancePlanSettingsUpdateRequest(warning, critical, staleWarning, staleCritical, weeks, crisisPlanReviewDays)
}
