package de.vinz.openfls.domains.documents

import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsResponse
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanSettingsService
import de.vinz.openfls.domains.documents.dto.CrisisPlanStatus
import de.vinz.openfls.domains.documents.entity.ClientDocument
import de.vinz.openfls.domains.documents.repository.ClientDocumentRepository
import de.vinz.openfls.domains.documents.service.CrisisPlanStatusService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.doReturn
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import java.time.Clock
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

class CrisisPlanStatusServiceTest {

    private val today = LocalDate.of(2026, 12, 13)
    private val clock = Clock.fixed(today.atTime(10, 0).atZone(ZoneId.systemDefault()).toInstant(), ZoneId.systemDefault())
    private val documentRepository: ClientDocumentRepository = mock()
    private val settingsService: AssistancePlanSettingsService = mock {
        on { get() } doReturn AssistancePlanSettingsResponse(30, 7, 14, 28, 12, crisisPlanReviewDays = 180)
    }
    private val service = CrisisPlanStatusService(documentRepository, settingsService, clock)

    @Test
    fun evaluate_withoutPlan_isMissing() {
        val status = service.evaluate(null, null, 180)

        assertThat(status.status).isEqualTo(CrisisPlanStatus.MISSING)
        assertThat(status.nextReviewDue).isNull()
    }

    @Test
    fun evaluate_lastDayOfCycle_isStillCurrent() {
        val status = service.evaluate(today.minusDays(180), null, 180)

        assertThat(status.status).isEqualTo(CrisisPlanStatus.CURRENT)
        assertThat(status.nextReviewDue).isEqualTo(today)
        assertThat(status.daysOverdue).isZero()
    }

    @Test
    fun evaluate_dayAfterCycle_isReviewDueWithDaysOverdue() {
        val status = service.evaluate(today.minusDays(185), null, 180)

        assertThat(status.status).isEqualTo(CrisisPlanStatus.REVIEW_DUE)
        assertThat(status.daysOverdue).isEqualTo(5)
    }

    @Test
    fun evaluate_recentReview_restartsTheCycle() {
        val status = service.evaluate(today.minusDays(400), LocalDateTime.of(today.minusDays(10), java.time.LocalTime.NOON), 180)

        assertThat(status.status).isEqualTo(CrisisPlanStatus.CURRENT)
        assertThat(status.nextReviewDue).isEqualTo(today.plusDays(170))
    }

    @Test
    fun evaluate_reviewOlderThanIssueDate_isIgnored() {
        val status = service.evaluate(today.minusDays(10), LocalDateTime.of(today.minusDays(300), java.time.LocalTime.NOON), 180)

        assertThat(status.nextReviewDue).isEqualTo(today.plusDays(170))
    }

    @Test
    fun getCrisisPlanByClientId_archivedClient_hasNoStatusButKeepsMetadata() {
        whenever(documentRepository.findByClientIdAndType(any(), any())).thenReturn(
            ClientDocument(id = 1, clientId = 3, fileName = "plan.pdf", issuedOn = today.minusDays(400))
        )

        val response = service.getCrisisPlanByClientId(3, archived = true)

        assertThat(response.status).isEqualTo(CrisisPlanStatus.NONE)
        assertThat(response.fileName).isEqualTo("plan.pdf")
        assertThat(response.daysOverdue).isZero()
    }

    @Test
    fun getStatusesByClientIds_marksClientsWithoutDocumentAsMissing() {
        whenever(documentRepository.findAllByClientIdInAndType(any(), any())).thenReturn(
            listOf(ClientDocument(id = 1, clientId = 3, issuedOn = today.minusDays(5)))
        )

        val statuses = service.getStatusesByClientIds(listOf(3L, 4L))

        assertThat(statuses[3L]?.status).isEqualTo(CrisisPlanStatus.CURRENT)
        assertThat(statuses[4L]?.status).isEqualTo(CrisisPlanStatus.MISSING)
    }
}
