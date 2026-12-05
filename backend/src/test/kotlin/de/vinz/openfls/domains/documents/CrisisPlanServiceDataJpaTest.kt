package de.vinz.openfls.domains.documents

import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.common.config.TimeConfiguration
import de.vinz.openfls.domains.assistancePlans.dto.AssistancePlanSettingsResponse
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanSettingsService
import de.vinz.openfls.domains.categories.entity.CategoryTemplate
import de.vinz.openfls.domains.categories.repository.CategoryTemplateRepository
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.clients.repository.ClientRepository
import de.vinz.openfls.domains.clients.service.ClientService
import de.vinz.openfls.domains.documents.dto.CrisisPlanDeleteResult
import de.vinz.openfls.domains.documents.dto.CrisisPlanReviewResult
import de.vinz.openfls.domains.documents.dto.CrisisPlanStatus
import de.vinz.openfls.domains.documents.dto.CrisisPlanUploadResult
import de.vinz.openfls.domains.documents.entity.ClientDocumentAuditAction
import de.vinz.openfls.domains.documents.repository.ClientDocumentAuditLogRepository
import de.vinz.openfls.domains.documents.repository.ClientDocumentContentRepository
import de.vinz.openfls.domains.documents.repository.ClientDocumentRepository
import de.vinz.openfls.domains.documents.service.CrisisPlanService
import de.vinz.openfls.domains.documents.service.CrisisPlanStatusService
import de.vinz.openfls.domains.documents.service.DatabaseDocumentContentStore
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.repository.InstitutionRepository
import de.vinz.openfls.domains.permissions.service.AccessService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import org.springframework.context.annotation.Import
import org.springframework.test.context.bean.override.mockito.MockitoBean
import java.time.LocalDate

@DataJpaTest
@Import(CrisisPlanService::class, CrisisPlanStatusService::class, DatabaseDocumentContentStore::class, TimeConfiguration::class)
class CrisisPlanServiceDataJpaTest {

    @Autowired lateinit var service: CrisisPlanService
    @Autowired lateinit var documentRepository: ClientDocumentRepository
    @Autowired lateinit var contentRepository: ClientDocumentContentRepository
    @Autowired lateinit var auditLogRepository: ClientDocumentAuditLogRepository
    @Autowired lateinit var clientRepository: ClientRepository
    @Autowired lateinit var institutionRepository: InstitutionRepository
    @Autowired lateinit var categoryTemplateRepository: CategoryTemplateRepository

    @MockitoBean lateinit var clientService: ClientService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var auditActorService: AuditActorService
    @MockitoBean lateinit var settingsService: AssistancePlanSettingsService

    private val pdf = "%PDF-1.7 test".toByteArray()
    private lateinit var institution: Institution
    private lateinit var client: Client

    @BeforeEach
    fun setUp() {
        institution = institutionRepository.save(Institution(name = "Inst", email = "a@b.c", phonenumber = "1"))
        val template = categoryTemplateRepository.save(CategoryTemplate(title = "T", description = "", withoutClient = false))
        client = clientRepository.save(Client(firstName = "Max", lastName = "Muster", categoryTemplate = template, institution = institution))
        whenever(clientService.getEntityById(client.id)).thenReturn(client)
        whenever(auditActorService.currentActor()).thenReturn("Anna Autorin")
        whenever(settingsService.get()).thenReturn(AssistancePlanSettingsResponse(30, 7, 14, 28, 12, 180))
    }

    @Test
    fun upload_validPdf_persistsMetadataContentAndAudit() {
        val result = service.upload(client.id, "plan.pdf", pdf, LocalDate.now().minusDays(3))

        assertThat(result).isInstanceOf(CrisisPlanUploadResult.Success::class.java)
        val response = (result as CrisisPlanUploadResult.Success).response
        assertThat(response.status).isEqualTo(CrisisPlanStatus.CURRENT)
        assertThat(response.sizeBytes).isEqualTo(pdf.size.toLong())
        assertThat(service.getContentByClientId(client.id)?.content).isEqualTo(pdf)
        assertThat(auditLogRepository.findAll().single().action).isEqualTo(ClientDocumentAuditAction.UPLOADED)
    }

    @Test
    fun upload_secondTime_replacesAndResetsReview() {
        service.upload(client.id, "alt.pdf", pdf, LocalDate.now().minusDays(30))
        service.review(client.id)
        val newer = "%PDF-1.7 neuer Stand".toByteArray()

        service.upload(client.id, "neu.pdf", newer, LocalDate.now())

        assertThat(documentRepository.findAll()).hasSize(1)
        assertThat(contentRepository.findAll()).hasSize(1)
        val plan = service.getCrisisPlanByClientId(client.id)!!
        assertThat(plan.fileName).isEqualTo("neu.pdf")
        assertThat(plan.lastReviewedAt).isNull()
        assertThat(service.getContentByClientId(client.id)?.content).isEqualTo(newer)
        assertThat(auditLogRepository.findAll().map { it.action })
            .containsExactly(ClientDocumentAuditAction.UPLOADED, ClientDocumentAuditAction.REVIEWED, ClientDocumentAuditAction.REPLACED)
    }

    @Test
    fun upload_invalidInput_isRejectedWithoutPersisting() {
        val future = LocalDate.now().plusDays(2)

        assertThat(service.upload(client.id, "x.pdf", ByteArray(0), LocalDate.now())).isEqualTo(CrisisPlanUploadResult.EmptyFile)
        assertThat(service.upload(client.id, "x.pdf", "kein pdf".toByteArray(), LocalDate.now())).isEqualTo(CrisisPlanUploadResult.NotPdf)
        assertThat(service.upload(client.id, "x.pdf", pdf, future)).isEqualTo(CrisisPlanUploadResult.IssuedOnInFuture)
        val tooLarge = ByteArray(CrisisPlanService.MAX_SIZE_BYTES + 1).also { "%PDF-".toByteArray().copyInto(it) }
        assertThat(service.upload(client.id, "x.pdf", tooLarge, LocalDate.now())).isEqualTo(CrisisPlanUploadResult.TooLarge)
        assertThat(service.upload(999, "x.pdf", pdf, LocalDate.now())).isEqualTo(CrisisPlanUploadResult.ClientNotFound)
        assertThat(documentRepository.findAll()).isEmpty()
    }

    @Test
    fun upload_fileNameWithPath_isReducedToTheName() {
        service.upload(client.id, "C:\\Users\\x\\..\\plan.pdf", pdf, LocalDate.now())

        assertThat(service.getCrisisPlanByClientId(client.id)?.fileName).isEqualTo("plan.pdf")
    }

    @Test
    fun archivedClient_isReadOnly() {
        service.upload(client.id, "plan.pdf", pdf, LocalDate.now())
        client.archived = true

        assertThat(service.upload(client.id, "x.pdf", pdf, LocalDate.now())).isEqualTo(CrisisPlanUploadResult.ClientArchived)
        assertThat(service.review(client.id)).isEqualTo(CrisisPlanReviewResult.ClientArchived)
        assertThat(service.delete(client.id)).isEqualTo(CrisisPlanDeleteResult.ClientArchived)
        assertThat(service.getCrisisPlanByClientId(client.id)?.status).isEqualTo(CrisisPlanStatus.NONE)
    }

    @Test
    fun review_setsTimestampAndPerson() {
        service.upload(client.id, "plan.pdf", pdf, LocalDate.now().minusDays(100))

        val result = service.review(client.id)

        val response = (result as CrisisPlanReviewResult.Success).response
        assertThat(response.lastReviewedAt).isNotNull()
        assertThat(response.lastReviewedBy).isEqualTo("Anna Autorin")
        assertThat(response.nextReviewDue).isEqualTo(LocalDate.now().plusDays(180))
    }

    @Test
    fun review_withoutPlan_isNotFound() {
        assertThat(service.review(client.id)).isEqualTo(CrisisPlanReviewResult.NotFound)
    }

    @Test
    fun delete_removesMetadataAndContent() {
        service.upload(client.id, "plan.pdf", pdf, LocalDate.now())

        val result = service.delete(client.id)

        assertThat(result).isInstanceOf(CrisisPlanDeleteResult.Success::class.java)
        assertThat(documentRepository.findAll()).isEmpty()
        assertThat(contentRepository.findAll()).isEmpty()
        assertThat(service.delete(client.id)).isEqualTo(CrisisPlanDeleteResult.NotFound)
        assertThat(auditLogRepository.findAll().last().action).isEqualTo(ClientDocumentAuditAction.DELETED)
    }

    @Test
    fun deleteAllByClientId_removesDocumentsOfClient() {
        service.upload(client.id, "plan.pdf", pdf, LocalDate.now())

        service.deleteAllByClientId(client.id)

        assertThat(documentRepository.findAll()).isEmpty()
        assertThat(contentRepository.findAll()).isEmpty()
    }

    @Test
    fun getCrisisPlanList_listsClientsWithAndWithoutPlanAndRights() {
        val template = categoryTemplateRepository.findAll().first()
        val other = clientRepository.save(Client(firstName = "Berta", lastName = "Beispiel", categoryTemplate = template, institution = institution))
        clientRepository.save(Client(firstName = "Archiv", lastName = "Alt", archived = true, categoryTemplate = template, institution = institution))
        service.upload(client.id, "plan.pdf", pdf, LocalDate.now().minusDays(200))
        whenever(accessService.isAdmin()).thenReturn(false)
        whenever(accessService.getAffiliatedInstitutionIds()).thenReturn(listOf(institution.id!!))

        val list = service.getCrisisPlanList()

        assertThat(list.map { it.clientId }).containsExactly(other.id, client.id)
        assertThat(list.single { it.clientId == other.id }.status).isEqualTo(CrisisPlanStatus.MISSING)
        assertThat(list.single { it.clientId == client.id }.status).isEqualTo(CrisisPlanStatus.REVIEW_DUE)
        assertThat(list.all { it.canManage }).isTrue()
    }

    @Test
    fun getCrisisPlanList_withoutAffiliation_cannotManage() {
        whenever(accessService.isAdmin()).thenReturn(false)
        whenever(accessService.getAffiliatedInstitutionIds()).thenReturn(emptyList())

        assertThat(service.getCrisisPlanList().single().canManage).isFalse()
    }
}
