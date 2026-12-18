package de.vinz.openfls.domains.plannedServices

import de.vinz.openfls.common.audit.AuditActorService
import de.vinz.openfls.common.config.TimeConfiguration
import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanRepository
import de.vinz.openfls.domains.assistancePlans.service.AssistancePlanService
import de.vinz.openfls.domains.categories.entity.CategoryTemplate
import de.vinz.openfls.domains.categories.repository.CategoryTemplateRepository
import de.vinz.openfls.domains.categories.service.CategoryTemplateService
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.clients.repository.ClientRepository
import de.vinz.openfls.domains.clients.service.ClientService
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.employees.repository.EmployeeRepository
import de.vinz.openfls.domains.employees.service.EmployeeAccessService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.goals.service.GoalService
import de.vinz.openfls.domains.hourTypes.service.HourTypeService
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.repository.InstitutionRepository
import de.vinz.openfls.domains.permissions.service.AccessService
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCalendarResult
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateRequest
import de.vinz.openfls.domains.plannedServices.dto.PlannedServiceCreateResult
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceCalendarService
import de.vinz.openfls.domains.plannedServices.service.PlannedServiceService
import de.vinz.openfls.domains.services.dto.ServicePlanningCalendarDto
import de.vinz.openfls.domains.services.entity.Service
import de.vinz.openfls.domains.services.repository.ServiceRepository
import de.vinz.openfls.domains.services.service.ServiceService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.eq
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
@Import(PlannedServiceService::class, PlannedServiceCalendarService::class, AuditActorService::class, TimeConfiguration::class)
class PlannedServiceCalendarServiceDataJpaTest {

    @Autowired lateinit var calendar: PlannedServiceCalendarService
    @Autowired lateinit var plannedServiceService: PlannedServiceService
    @Autowired lateinit var serviceRepository: ServiceRepository
    @Autowired lateinit var institutionRepository: InstitutionRepository
    @Autowired lateinit var clientRepository: ClientRepository
    @Autowired lateinit var employeeRepository: EmployeeRepository
    @Autowired lateinit var categoryTemplateRepository: CategoryTemplateRepository
    @Autowired lateinit var assistancePlanRepository: AssistancePlanRepository

    @MockitoBean lateinit var serviceService: ServiceService
    @MockitoBean lateinit var clientService: ClientService
    @MockitoBean lateinit var employeeService: EmployeeService
    @MockitoBean lateinit var assistancePlanService: AssistancePlanService
    @MockitoBean lateinit var hourTypeService: HourTypeService
    @MockitoBean lateinit var goalService: GoalService
    @MockitoBean lateinit var categoryTemplateService: CategoryTemplateService
    @MockitoBean lateinit var accessService: AccessService
    @MockitoBean lateinit var employeeAccessService: EmployeeAccessService

    private lateinit var institution: Institution
    private lateinit var otherInstitution: Institution
    private lateinit var client: Client
    private lateinit var archivedClient: Client
    private lateinit var me: Employee
    private lateinit var colleague: Employee
    private lateinit var plan: AssistancePlan
    private lateinit var otherPlan: AssistancePlan
    private lateinit var archivedPlan: AssistancePlan

    // Woche Mo 04.05. – So 10.05.2026 liegt in der Vergangenheit; Mo 04.01.2100 in der Zukunft.
    private val monday = LocalDate.of(2026, 5, 4)

    @BeforeEach
    fun setUp() {
        institution = institutionRepository.save(Institution(name = "A", email = "a@b.c", phonenumber = "1"))
        otherInstitution = institutionRepository.save(Institution(name = "B", email = "d@e.f", phonenumber = "2"))
        val template = categoryTemplateRepository.save(CategoryTemplate(title = "T", description = "", withoutClient = false))
        client = clientRepository.save(Client(firstName = "Max", lastName = "Muster", categoryTemplate = template, institution = institution))
        archivedClient = clientRepository.save(
            Client(firstName = "Alt", lastName = "Archiv", categoryTemplate = template, institution = institution)
        )
        me = employeeRepository.save(Employee(firstname = "Ich", lastname = "Selbst"))
        colleague = employeeRepository.save(Employee(firstname = "Kol", lastname = "Lege"))
        plan = savePlan(client, institution)
        otherPlan = savePlan(client, otherInstitution)
        archivedPlan = savePlan(archivedClient, institution)

        whenever(accessService.getId()).thenReturn(me.id!!)
        whenever(accessService.isAdmin()).thenReturn(false)
        whenever(accessService.canWriteEntries(institution.id!!)).thenReturn(true)
        whenever(accessService.isLeader(institution.id!!)).thenReturn(true)
        whenever(accessService.getLeadingInstitutionIds()).thenReturn(listOf(institution.id!!))
        whenever(accessService.getWriteRightsInstitutionIds(me.id!!)).thenReturn(listOf(institution.id!!))
        whenever(accessService.getReadRightsInstitutionIds()).thenReturn(listOf(institution.id!!))
        whenever(clientService.getEntityById(client.id)).thenReturn(client)
        whenever(employeeService.getEntityById(colleague.id!!)).thenReturn(colleague)
        whenever(employeeService.getEntityById(me.id!!)).thenReturn(me)
        whenever(serviceService.getPlanningCalendarServicesByEmployeeId(any(), any(), any(), any(), any(), any())).thenReturn(emptyList())
        whenever(serviceService.getPlanningCalendarServicesByClientId(any(), any(), any(), any(), any(), any())).thenReturn(emptyList())
        whenever(serviceService.getPlanningCalendarServicesByInstitutionId(any(), any(), any())).thenReturn(emptyList())
    }

    private fun savePlan(forClient: Client, inInstitution: Institution): AssistancePlan {
        val saved = assistancePlanRepository.save(
            AssistancePlan(start = LocalDate.of(2026, 1, 1), end = LocalDate.of(2100, 12, 31), client = forClient, institution = inInstitution)
        )
        whenever(assistancePlanService.getEntityById(saved.id)).thenReturn(saved)
        whenever(accessService.canWriteEntries(inInstitution.id!!)).thenReturn(true)
        return saved
    }

    private fun plan(forPlan: AssistancePlan, date: LocalDate, from: Int = 10, title: String = "Termin", employeeId: Long? = null): Long {
        whenever(employeeService.getEntityById(employeeId ?: -1)).thenReturn(employeeId?.let { employeeRepository.findById(it).get() })
        whenever(accessService.getWriteRightsInstitutionIds(employeeId ?: -1)).thenReturn(listOf(forPlan.institution!!.id!!))
        val result = plannedServiceService.create(
            PlannedServiceCreateRequest(
                assistancePlanId = forPlan.id, date = date, startTime = LocalTime.of(from, 0), endTime = LocalTime.of(from + 1, 0),
                title = title, assignedEmployeeId = employeeId
            )
        ) as PlannedServiceCreateResult.Success
        return result.response.plannedServices[0].id
    }

    private fun archive(target: Client) {
        target.archived = true
        clientRepository.save(target)
    }

    private fun success(result: PlannedServiceCalendarResult) = (result as PlannedServiceCalendarResult.Success).response

    @Test
    fun institutionWeek_returnsOnlyThatWeekMondayToSunday_andFlagsMissedAndCancelled() {
        plan(plan, monday, title = "Mo")
        plan(plan, monday.plusDays(6), title = "So")
        plan(plan, monday.plusDays(7), title = "Folgewoche")
        plan(plan, monday.minusDays(1), title = "Vorwoche")
        val cancelled = plan(plan, monday.plusDays(2), title = "Abgesagt")
        plannedServiceService.cancel(cancelled, PlannedServiceScope.THIS)
        val future = LocalDate.of(2100, 1, 4)
        plan(plan, future, title = "Zukunft")

        val week = success(calendar.getInstitutionWeek(institution.id!!, monday.plusDays(3)))
        val futureWeek = success(calendar.getInstitutionWeek(institution.id!!, future))

        assertThat(week.weekStart).isEqualTo(monday)
        assertThat(week.weekEnd).isEqualTo(monday.plusDays(6))
        assertThat(week.plannedServices.map { it.title }).containsExactly("Mo", "Abgesagt", "So")
        assertThat(week.plannedServices.first { it.title == "Mo" }.missed).isTrue()
        assertThat(week.plannedServices.first { it.title == "Abgesagt" }.missed).isFalse()
        assertThat(week.plannedServices.first().clientName).isEqualTo("Max Muster")
        assertThat(futureWeek.plannedServices.single().missed).isFalse()
    }

    @Test
    fun institutionWeek_listsUntimedTermsFirstOfTheirDay_andMarksPastOnesMissed() {
        plan(plan, monday, from = 9, title = "Mit Zeit")
        plannedServiceService.create(
            PlannedServiceCreateRequest(assistancePlanId = plan.id, date = monday, startTime = null, endTime = null, title = "Ohne Zeit")
        )
        plannedServiceService.create(
            PlannedServiceCreateRequest(assistancePlanId = plan.id, date = LocalDate.of(2100, 1, 4), title = "Zukunft ohne Zeit")
        )

        val week = success(calendar.getInstitutionWeek(institution.id!!, monday))
        val future = success(calendar.getInstitutionWeek(institution.id!!, LocalDate.of(2100, 1, 4)))

        assertThat(week.plannedServices.map { it.title }).containsExactly("Ohne Zeit", "Mit Zeit")
        val untimed = week.plannedServices.first()
        assertThat(untimed.start).isNull()
        assertThat(untimed.date).isEqualTo(monday)
        assertThat(untimed.missed).isTrue()
        assertThat(future.plannedServices.single().missed).isFalse()
    }

    @Test
    fun institutionWeek_withWriteRightButNotLeader_isForbidden() {
        // Der Bereichskalender zeigt die Kalender aller Mitarbeitenden: Schreibrecht reicht dafür nicht.
        whenever(accessService.isLeader(institution.id!!)).thenReturn(false)

        assertThat(calendar.getInstitutionWeek(institution.id!!, monday)).isEqualTo(PlannedServiceCalendarResult.Forbidden)
    }

    @Test
    fun myWeek_showsOnlyWritableInstitutionsAndNoArchivedClients() {
        plan(plan, monday, title = "Eigener Bereich")
        plan(otherPlan, monday, from = 12, title = "Fremder Bereich")
        plan(archivedPlan, monday, from = 14, title = "Archiviert")
        archive(archivedClient)

        val week = success(calendar.getMyWeek(monday))

        assertThat(week.plannedServices.map { it.title }).containsExactly("Eigener Bereich")
    }

    @Test
    fun myWeek_linksServicesToTheirPlannedService() {
        val plannedId = plan(plan, monday, title = "Geplant")
        val service = serviceRepository.save(
            Service(
                start = monday.atTime(10, 15), end = monday.atTime(11, 0), minutes = 45, title = "Ist", client = client, employee = me,
                institution = institution, assistancePlan = plan
            )
        )
        val unplanned = serviceRepository.save(
            Service(
                start = monday.atTime(15, 0), end = monday.atTime(16, 0), minutes = 60, title = "Ungeplant", client = client, employee = me,
                institution = institution, assistancePlan = plan
            )
        )
        plannedServiceService.markTakenOver(plannedServiceService.getEntityById(plannedId)!!, service, me)
        whenever(serviceService.getPlanningCalendarServicesByEmployeeId(any(), any(), any(), any(), any(), any())).thenReturn(
            listOf(service, unplanned).map {
                ServicePlanningCalendarDto(
                    it.id, it.start, it.end, it.title, client.id, "Max", "Muster", institution.id!!, plan.id, me.id!!, "Ich", "Selbst"
                )
            }
        )

        val week = success(calendar.getMyWeek(monday))

        assertThat(week.services.first { it.id == service.id }.plannedServiceId).isEqualTo(plannedId)
        assertThat(week.services.first { it.id == unplanned.id }.plannedServiceId).isNull()
        val planned = week.plannedServices.single()
        assertThat(planned.takenOverServiceId).isEqualTo(service.id)
        assertThat(planned.takenOverByEmployeeName).isEqualTo("Ich Selbst")
        assertThat(planned.assignedEmployeeId).isEqualTo(me.id)
    }

    @Test
    fun clientWeek_includesArchivedClientAndOnlyWritableInstitutions() {
        plan(plan, monday, title = "Sichtbar")
        plan(otherPlan, monday, from = 14, title = "Anderer Bereich")

        val week = success(calendar.getClientWeek(client.id, monday))

        assertThat(week.plannedServices.map { it.title }).containsExactly("Sichtbar")
        whenever(clientService.getEntityById(archivedClient.id)).thenReturn(archivedClient)
        plan(archivedPlan, monday, title = "Archivierte Klientin")
        archive(archivedClient)
        assertThat(success(calendar.getClientWeek(archivedClient.id, monday)).plannedServices.map { it.title })
            .containsExactly("Archivierte Klientin")
        assertThat(calendar.getClientWeek(9999, monday)).isEqualTo(PlannedServiceCalendarResult.NotFound)
    }

    @Test
    fun employeeWeek_showsAssignedTermsOnly_andProtectsForeignPeople() {
        whenever(accessService.getWriteRightsInstitutionIds(colleague.id!!)).thenReturn(listOf(institution.id!!))
        plan(plan, monday, title = "Zugewiesen", employeeId = colleague.id!!)
        plan(plan, monday, from = 14, title = "Niemand")
        whenever(accessService.canReadEmployee(colleague.id!!)).thenReturn(false)

        assertThat(calendar.getEmployeeWeek(colleague.id!!, monday)).isEqualTo(PlannedServiceCalendarResult.Forbidden)

        whenever(accessService.canReadEmployee(colleague.id!!)).thenReturn(true)
        val week = success(calendar.getEmployeeWeek(colleague.id!!, monday))

        assertThat(week.plannedServices.map { it.title }).containsExactly("Zugewiesen")
        assertThat(week.plannedServices.single().assignedEmployeeName).isEqualTo("Kol Lege")
        assertThat(calendar.getEmployeeWeek(9999, monday)).isEqualTo(PlannedServiceCalendarResult.NotFound)
    }

    @Test
    fun employeeWeek_ofForeignPerson_isLimitedToLedInstitutions() {
        // Leitung nur von „A“; in „B“ hat die Betrachterin Schreibrecht, darf dort aber nicht in fremde Kalender sehen.
        whenever(accessService.getWriteRightsInstitutionIds(me.id!!)).thenReturn(listOf(institution.id!!, otherInstitution.id!!))
        whenever(accessService.getReadRightsInstitutionIds()).thenReturn(listOf(institution.id!!, otherInstitution.id!!))
        whenever(accessService.canReadEmployee(colleague.id!!)).thenReturn(true)
        plan(plan, monday, title = "In A", employeeId = colleague.id!!)
        plan(otherPlan, monday, from = 14, title = "In B", employeeId = colleague.id!!)

        val foreign = success(calendar.getEmployeeWeek(colleague.id!!, monday))
        verify(serviceService).getPlanningCalendarServicesByEmployeeId(eq(colleague.id!!), eq(me.id!!), eq(listOf(institution.id!!)), any(), any(), any())

        assertThat(foreign.plannedServices.map { it.title }).containsExactly("In A")
    }

    @Test
    fun openSlots_listOnlyOpenTermsOfTheGivenPlansAndDays_withAssignment() {
        plan(plan, monday, title = "Offen", employeeId = colleague.id!!)
        plannedServiceService.create(
            PlannedServiceCreateRequest(assistancePlanId = plan.id, date = monday.plusDays(1), startTime = null, endTime = null, title = "Ohne Zeit")
        )
        val cancelled = plan(plan, monday.plusDays(2), title = "Abgesagt")
        plannedServiceService.cancel(cancelled, PlannedServiceScope.THIS)
        plan(plan, monday.plusDays(7), title = "Folgewoche")
        plan(otherPlan, monday, from = 15, title = "Anderer Plan")

        val slots = plannedServiceService.getOpenSlotsByAssistancePlanIdsAndPeriod(listOf(plan.id), monday, monday.plusDays(6))

        assertThat(slots).hasSize(2)
        assertThat(slots.map { it.assistancePlanId }.toSet()).containsExactly(plan.id)
        assertThat(slots.first { it.date == monday }.assignedEmployeeId).isEqualTo(colleague.id)
        assertThat(slots.first { it.date == monday.plusDays(1) }.start).isNull()
        assertThat(plannedServiceService.getOpenSlotsByAssistancePlanIdsAndPeriod(emptyList(), monday, monday)).isEmpty()
    }
}
