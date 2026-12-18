package de.vinz.openfls.domains.services.repository

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanRepository
import de.vinz.openfls.domains.categories.entity.CategoryTemplate
import de.vinz.openfls.domains.categories.repository.CategoryTemplateRepository
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.clients.repository.ClientRepository
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.employees.repository.EmployeeRepository
import de.vinz.openfls.domains.hourTypes.entity.HourType
import de.vinz.openfls.domains.hourTypes.repository.HourTypeRepository
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.repository.InstitutionRepository
import de.vinz.openfls.domains.services.entity.Service
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import java.time.LocalDateTime

/** Der Planungskalender zeigt Leistungen einer Woche; fremde Bereiche bleiben verborgen, eigene Leistungen immer sichtbar. */
@DataJpaTest
class ServicePlanningCalendarRepositoryDataJpaTest {

    @Autowired lateinit var serviceRepository: ServiceRepository
    @Autowired lateinit var assistancePlanRepository: AssistancePlanRepository
    @Autowired lateinit var clientRepository: ClientRepository
    @Autowired lateinit var employeeRepository: EmployeeRepository
    @Autowired lateinit var institutionRepository: InstitutionRepository
    @Autowired lateinit var categoryTemplateRepository: CategoryTemplateRepository
    @Autowired lateinit var hourTypeRepository: HourTypeRepository

    private lateinit var readable: Institution
    private lateinit var foreign: Institution
    private lateinit var client: Client
    private lateinit var me: Employee
    private lateinit var colleague: Employee
    private lateinit var readablePlan: AssistancePlan
    private lateinit var foreignPlan: AssistancePlan
    private lateinit var hourType: HourType

    private val from = LocalDateTime.of(2026, 5, 4, 0, 0)
    private val until = LocalDateTime.of(2026, 5, 11, 0, 0)

    @BeforeEach
    fun setUp() {
        readable = institutionRepository.save(Institution(name = "Lesbar", email = "a@b.c", phonenumber = "1"))
        foreign = institutionRepository.save(Institution(name = "Fremd", email = "d@e.f", phonenumber = "2"))
        val template = categoryTemplateRepository.save(CategoryTemplate(title = "T", description = "", withoutClient = false))
        client = clientRepository.save(Client(firstName = "Max", lastName = "Muster", categoryTemplate = template, institution = readable))
        me = employeeRepository.save(Employee(firstname = "Ich", lastname = "Selbst"))
        colleague = employeeRepository.save(Employee(firstname = "Kol", lastname = "Lege"))
        hourType = hourTypeRepository.save(HourType(title = "FLS", price = 1.0))
        readablePlan = assistancePlanRepository.save(AssistancePlan(client = client, institution = readable))
        foreignPlan = assistancePlanRepository.save(AssistancePlan(client = client, institution = foreign))
    }

    private fun save(
        start: LocalDateTime, employee: Employee, institution: Institution = readable, plan: AssistancePlan = readablePlan, title: String = "T"
    ) = serviceRepository.save(
        Service(
            start = start, end = start.plusHours(1), minutes = 60, title = title, content = "geheim", client = client, employee = employee,
            institution = institution, hourType = hourType, assistancePlan = plan
        )
    )

    @Test
    fun byEmployee_returnsOnlyThatWeekAndPerson_withNames() {
        val inWeek = save(LocalDateTime.of(2026, 5, 4, 0, 0), me)
        save(LocalDateTime.of(2026, 5, 10, 23, 0), me)
        save(LocalDateTime.of(2026, 5, 11, 0, 0), me)
        save(LocalDateTime.of(2026, 5, 3, 23, 0), me)
        save(LocalDateTime.of(2026, 5, 5, 9, 0), colleague)

        val result = serviceRepository.findPlanningCalendarByEmployeeId(me.id!!, me.id!!, listOf(readable.id!!), false, from, until)

        assertThat(result).hasSize(2)
        assertThat(result[0].id).isEqualTo(inWeek.id)
        assertThat(result[0].clientFirstName).isEqualTo("Max")
        assertThat(result[0].employeeLastname).isEqualTo("Selbst")
        assertThat(result[0].institutionId).isEqualTo(readable.id)
    }

    @Test
    fun byEmployee_hidesForeignInstitutionForOtherViewer_butNotForOwnerOrAdmin() {
        save(LocalDateTime.of(2026, 5, 5, 9, 0), colleague, foreign, foreignPlan)

        val asOther = serviceRepository.findPlanningCalendarByEmployeeId(colleague.id!!, me.id!!, listOf(readable.id!!), false, from, until)
        val asOwner = serviceRepository.findPlanningCalendarByEmployeeId(colleague.id!!, colleague.id!!, listOf(-1L), false, from, until)
        val asAdmin = serviceRepository.findPlanningCalendarByEmployeeId(colleague.id!!, me.id!!, listOf(-1L), true, from, until)

        assertThat(asOther).isEmpty()
        assertThat(asOwner).hasSize(1)
        assertThat(asAdmin).hasSize(1)
    }

    @Test
    fun byClient_appliesVisibilityRule() {
        save(LocalDateTime.of(2026, 5, 5, 9, 0), colleague)
        save(LocalDateTime.of(2026, 5, 6, 9, 0), colleague, foreign, foreignPlan)
        save(LocalDateTime.of(2026, 5, 7, 9, 0), me, foreign, foreignPlan)

        val result = serviceRepository.findPlanningCalendarByClientId(client.id, me.id!!, listOf(readable.id!!), false, from, until)

        assertThat(result.map { it.start.dayOfMonth }).containsExactly(5, 7)
    }

    @Test
    fun byInstitution_returnsAllOfThatInstitution() {
        save(LocalDateTime.of(2026, 5, 5, 9, 0), colleague)
        save(LocalDateTime.of(2026, 5, 6, 9, 0), me)
        save(LocalDateTime.of(2026, 5, 7, 9, 0), me, foreign, foreignPlan)

        val result = serviceRepository.findPlanningCalendarByInstitutionId(readable.id!!, from, until)

        assertThat(result.map { it.start.dayOfMonth }).containsExactly(5, 6)
    }
}
