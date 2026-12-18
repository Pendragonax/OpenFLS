package de.vinz.openfls.domains.plannedServices

import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.common.config.TimeConfiguration
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanHour
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanRepository
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.categories.entity.CategoryTemplate
import de.vinz.openfls.domains.categories.repository.CategoryTemplateRepository
import de.vinz.openfls.domains.categories.service.CategoryTemplateService
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.clients.repository.ClientRepository
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.employees.repository.EmployeeRepository
import de.vinz.openfls.domains.employees.service.EmployeeAccessService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.hourTypes.entity.HourType
import de.vinz.openfls.domains.hourTypes.repository.HourTypeRepository
import de.vinz.openfls.domains.hourTypes.service.HourTypeService
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.repository.InstitutionRepository
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverPrefillResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceTakeOverResult
import de.vinz.openfls.domains.plannedServices.repository.PlannedServiceAuditLogRepository
import de.vinz.openfls.domains.plannedServices.repository.PlannedServiceRepository
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceService
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceTakeOverService
import de.vinz.openfls.domains.services.dto.ServiceCreateRequest
import de.vinz.openfls.domains.services.dto.ServiceCreateResult
import de.vinz.openfls.domains.services.dto.ServiceWithGoalsAndCategoriesResponse
import de.vinz.openfls.domains.services.entity.Service
import de.vinz.openfls.domains.services.repository.ServiceRepository
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import org.springframework.context.annotation.Import
import org.springframework.test.context.bean.override.mockito.MockitoBean
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime

@DataJpaTest
@Import(PlannedServiceService::class, PlannedServiceTakeOverService::class, AuditActorService::class, TimeConfiguration::class)
class PlannedServiceTakeOverServiceDataJpaTest {

    @Autowired lateinit var takeOverService: PlannedServiceTakeOverService
    @Autowired lateinit var plannedServiceService: PlannedServiceService
    @Autowired lateinit var plannedServiceRepository: PlannedServiceRepository
    @Autowired lateinit var auditLogRepository: PlannedServiceAuditLogRepository
    @Autowired lateinit var serviceRepository: ServiceRepository
    @Autowired lateinit var institutionRepository: InstitutionRepository
    @Autowired lateinit var clientRepository: ClientRepository
    @Autowired lateinit var employeeRepository: EmployeeRepository
    @Autowired lateinit var hourTypeRepository: HourTypeRepository
    @Autowired lateinit var categoryTemplateRepository: CategoryTemplateRepository
    @Autowired lateinit var assistancePlanRepository: AssistancePlanRepository

    @MockitoBean lateinit var serviceService: ServiceService
    @MockitoBean lateinit var assistancePlanService: AssistancePlanService
    @MockitoBean lateinit var hourTypeService: HourTypeService
    @MockitoBean lateinit var employeeService: EmployeeService
    @MockitoBean lateinit var goalService: GoalService
    @MockitoBean lateinit var categoryTemplateService: CategoryTemplateService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var employeeAccessService: EmployeeAccessService

    private lateinit var institution: Institution
    private lateinit var client: Client
    private lateinit var plan: AssistancePlan
    private lateinit var hourType: HourType
    private lateinit var taker: Employee
    private var plannedId: Long = 0

    @BeforeEach
    fun setUp() {
        institution = institutionRepository.save(Institution(name = "Inst", email = "a@b.c", phonenumber = "1"))
        val template = categoryTemplateRepository.save(CategoryTemplate(title = "T", description = "", withoutClient = false))
        client = clientRepository.save(Client(firstName = "Max", lastName = "Muster", categoryTemplate = template, institution = institution))
        hourType = hourTypeRepository.save(HourType(title = "FLS", price = 1.0))
        plan = assistancePlanRepository.save(
            AssistancePlan(start = LocalDate.of(2026, 1, 1), end = LocalDate.of(2026, 12, 31), client = client, institution = institution)
        )
        plan.hours.add(AssistancePlanHour(assistancePlan = plan, hourType = hourType))
        assistancePlanRepository.save(plan)
        taker = employeeRepository.save(Employee(firstname = "Tina", lastname = "Taker"))

        whenever(assistancePlanService.getEntityById(plan.id)).thenReturn(plan)
        whenever(hourTypeService.getEntityById(hourType.id)).thenReturn(hourType)
        whenever(accessService.canWriteEntries(institution.id!!)).thenReturn(true)
        whenever(accessService.getId()).thenReturn(taker.id!!)
        whenever(employeeService.getEntityById(taker.id!!)).thenReturn(taker)

        val created = plannedServiceService.create(
            PlannedServiceCreateRequest(
                assistancePlanId = plan.id, date = LocalDate.of(2026, 5, 4), startTime = LocalTime.of(10, 0),
                endTime = LocalTime.of(11, 0), title = "Plan", hourTypeId = hourType.id
            )
        ) as PlannedServiceCreateResult.Success
        plannedId = created.response.plannedServices[0].id
    }

    private fun takeOverRequest(hourTypeId: Long = hourType.id) = PlannedServiceTakeOverRequest(
        start = LocalDateTime.of(2026, 5, 4, 10, 15), end = LocalDateTime.of(2026, 5, 4, 11, 0), title = "Ist", hourTypeId = hourTypeId
    )

    /** Der Mock speichert die erfasste Leistung wirklich, damit die Verknüpfung auf eine existierende Zeile zeigt. */
    private fun stubServiceCreation(): Service {
        val saved = serviceRepository.save(
            Service(
                start = LocalDateTime.of(2026, 5, 4, 10, 15), end = LocalDateTime.of(2026, 5, 4, 11, 0), minutes = 45,
                client = client, employee = taker, institution = institution, hourType = hourType, assistancePlan = plan
            )
        )
        whenever(serviceService.create(any())).thenReturn(ServiceCreateResult.Success(ServiceWithGoalsAndCategoriesResponse.from(saved)))
        whenever(serviceService.getEntityById(saved.id)).thenReturn(saved)
        return saved
    }

    @Test
    fun takeOver_linksServiceMarksTakenOverAndOverwritesAssignee() {
        val saved = stubServiceCreation()

        val result = takeOverService.takeOver(plannedId, takeOverRequest())

        assertThat((result as PlannedServiceTakeOverResult.Success).response.id).isEqualTo(saved.id)
        val planned = plannedServiceRepository.findById(plannedId).get()
        assertThat(planned.status).isEqualTo(PlannedServiceStatus.TAKEN_OVER)
        assertThat(planned.takenOverService?.id).isEqualTo(saved.id)
        assertThat(planned.assignedEmployee?.id).isEqualTo(taker.id)
        assertThat(auditLogRepository.findAll().map { it.action }).contains(PlannedServiceAuditAction.TAKE_OVER)
    }

    @Test
    fun takeOver_usesClientPlanAndInstitutionOfThePlannedService() {
        stubServiceCreation()

        takeOverService.takeOver(plannedId, takeOverRequest())

        val captor = argumentCaptor<ServiceCreateRequest>()
        verify(serviceService).create(captor.capture())
        assertThat(captor.firstValue.clientId).isEqualTo(client.id)
        assertThat(captor.firstValue.assistancePlanId).isEqualTo(plan.id)
        assertThat(captor.firstValue.institutionId).isEqualTo(institution.id)
        assertThat(captor.firstValue.start).isEqualTo(LocalDateTime.of(2026, 5, 4, 10, 15))
    }

    @Test
    fun takeOver_secondTime_isAlreadyTakenOver() {
        stubServiceCreation()
        takeOverService.takeOver(plannedId, takeOverRequest())

        assertThat(takeOverService.takeOver(plannedId, takeOverRequest())).isEqualTo(PlannedServiceTakeOverResult.AlreadyTakenOver)
        assertThat(takeOverService.getPrefillById(plannedId)).isEqualTo(PlannedServiceTakeOverPrefillResult.AlreadyTakenOver)
    }

    @Test
    fun takeOver_cancelledTerm_isRejected() {
        plannedServiceService.cancel(plannedId, PlannedServiceScope.THIS)

        assertThat(takeOverService.takeOver(plannedId, takeOverRequest())).isEqualTo(PlannedServiceTakeOverResult.Cancelled)
        assertThat(takeOverService.getPrefillById(plannedId)).isEqualTo(PlannedServiceTakeOverPrefillResult.Cancelled)
    }

    @Test
    fun takeOver_withoutWriteRightOrUnknown() {
        whenever(accessService.canWriteEntries(institution.id!!)).thenReturn(false)

        assertThat(takeOverService.takeOver(plannedId, takeOverRequest())).isEqualTo(PlannedServiceTakeOverResult.Forbidden)
        assertThat(takeOverService.getPrefillById(plannedId)).isEqualTo(PlannedServiceTakeOverPrefillResult.Forbidden)
        assertThat(takeOverService.takeOver(9999, takeOverRequest())).isEqualTo(PlannedServiceTakeOverResult.NotFound)
        assertThat(plannedServiceRepository.findById(plannedId).get().status).isEqualTo(PlannedServiceStatus.OPEN)
    }

    @Test
    fun takeOver_serviceRejected_keepsTermOpen() {
        whenever(serviceService.create(any())).thenReturn(ServiceCreateResult.InvalidTimeRange)

        val result = takeOverService.takeOver(plannedId, takeOverRequest())

        assertThat(result).isEqualTo(PlannedServiceTakeOverResult.InvalidTimeRange)
        assertThat(plannedServiceRepository.findById(plannedId).get().status).isEqualTo(PlannedServiceStatus.OPEN)
    }

    @Test
    fun prefill_returnsPlannedContent() {
        val result = takeOverService.getPrefillById(plannedId) as PlannedServiceTakeOverPrefillResult.Success

        assertThat(result.response.hourTypeReset).isFalse()
        assertThat(result.response.plannedService.hourTypeId).isEqualTo(hourType.id)
        assertThat(result.response.plannedService.title).isEqualTo("Plan")
    }

    @Test
    fun prefill_hourTypeNoLongerInPlan_isResetAndFlagged() {
        plan.hours.clear()
        assistancePlanRepository.save(plan)

        val result = takeOverService.getPrefillById(plannedId) as PlannedServiceTakeOverPrefillResult.Success

        assertThat(result.response.hourTypeReset).isTrue()
        assertThat(result.response.plannedService.hourTypeId).isNull()
    }

    @Test
    fun release_afterServiceDeleted_reopensTermAndAllowsNewTakeOver() {
        val saved = stubServiceCreation()
        takeOverService.takeOver(plannedId, takeOverRequest())

        plannedServiceService.releaseByTakenOverServiceId(saved.id)

        val planned = plannedServiceRepository.findById(plannedId).get()
        assertThat(planned.status).isEqualTo(PlannedServiceStatus.OPEN)
        assertThat(planned.takenOverService).isNull()
        assertThat(auditLogRepository.findAll().map { it.action }).contains(PlannedServiceAuditAction.RELEASE)
        assertThat(plannedServiceService.isTakenOverServiceId(saved.id)).isFalse()
    }
}
