package de.vinz.openfls.domains.services.repository

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanRepository
import de.vinz.openfls.domains.categories.entity.Category
import de.vinz.openfls.domains.categories.entity.CategoryTemplate
import de.vinz.openfls.domains.categories.repository.CategoryRepository
import de.vinz.openfls.domains.categories.repository.CategoryTemplateRepository
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.clients.repository.ClientRepository
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.employees.repository.EmployeeRepository
import de.vinz.openfls.domains.goals.entity.Goal
import de.vinz.openfls.domains.goals.repository.GoalRepository
import de.vinz.openfls.domains.hourTypes.entity.HourType
import de.vinz.openfls.domains.hourTypes.repository.HourTypeRepository
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.repository.InstitutionRepository
import de.vinz.openfls.domains.services.entity.Service
import de.vinz.openfls.domains.sponsors.entity.Sponsor
import de.vinz.openfls.domains.sponsors.repository.SponsorRepository
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import java.time.LocalDate
import java.time.LocalDateTime

/** Leistungen eines Hilfeplans für die Ansichten: nur sichtbare, mit Kategorien, nach Beginn sortiert. */
@DataJpaTest
class AssistancePlanServiceViewRepositoryDataJpaTest {

    @Autowired lateinit var serviceRepository: ServiceRepository
    @Autowired lateinit var assistancePlanRepository: AssistancePlanRepository
    @Autowired lateinit var clientRepository: ClientRepository
    @Autowired lateinit var employeeRepository: EmployeeRepository
    @Autowired lateinit var institutionRepository: InstitutionRepository
    @Autowired lateinit var categoryTemplateRepository: CategoryTemplateRepository
    @Autowired lateinit var categoryRepository: CategoryRepository
    @Autowired lateinit var sponsorRepository: SponsorRepository
    @Autowired lateinit var hourTypeRepository: HourTypeRepository
    @Autowired lateinit var goalRepository: GoalRepository

    private lateinit var readable: Institution
    private lateinit var foreign: Institution
    private lateinit var client: Client
    private lateinit var me: Employee
    private lateinit var other: Employee
    private lateinit var plan: AssistancePlan
    private lateinit var hourType: HourType
    private lateinit var category: Category

    @BeforeEach
    fun setUp() {
        readable = institutionRepository.save(Institution(name = "Lesbar", email = "a@b.c", phonenumber = "1"))
        foreign = institutionRepository.save(Institution(name = "Fremd", email = "d@e.f", phonenumber = "2"))
        val template = categoryTemplateRepository.save(CategoryTemplate(title = "T", description = "", withoutClient = false))
        category = categoryRepository.save(Category(title = "Alltag", shortcut = "AL", categoryTemplate = template))
        val sponsor = sponsorRepository.save(Sponsor(name = "Sponsor"))
        hourType = hourTypeRepository.save(HourType(title = "Fachleistung", price = 1.0))
        client = clientRepository.save(Client(firstName = "Max", lastName = "Mustermann", institution = readable, categoryTemplate = template))
        me = employeeRepository.save(Employee(firstname = "Anna", lastname = "Ich"))
        other = employeeRepository.save(Employee(firstname = "Cem", lastname = "Fremd"))
        plan = assistancePlanRepository.save(
            AssistancePlan(start = LocalDate.of(2026, 1, 1), end = LocalDate.of(2026, 12, 31), client = client, sponsor = sponsor, institution = readable)
        )
    }

    @Test
    fun returnsVisibleServicesWithCategoriesSortedByStart() {
        save(5, me, readable, category)
        save(3, other, readable)
        save(4, other, foreign)

        val services = serviceRepository.findVisibleWithCategoriesByAssistancePlanId(plan.id!!, me.id!!, listOf(readable.id!!), false)

        assertThat(services.map { it.start.dayOfMonth }).containsExactly(3, 5)
        assertThat(services.last().categorys.map { it.shortcut }).containsExactly("AL")
    }

    @Test
    fun ownServicesStayVisibleInForeignInstitution_andAdminSeesAll() {
        save(3, me, foreign)
        save(4, other, foreign)

        assertThat(serviceRepository.findVisibleWithCategoriesByAssistancePlanId(plan.id!!, me.id!!, listOf(-1L), false)).hasSize(1)
        assertThat(serviceRepository.findVisibleWithCategoriesByAssistancePlanId(plan.id!!, me.id!!, listOf(-1L), true)).hasSize(2)
    }

    @Test
    fun countsAllServicesOfAGoalRegardlessOfVisibility() {
        val goal = goalRepository.save(Goal(title = "Kochen", assistancePlan = plan))
        val unused = goalRepository.save(Goal(title = "Frei", assistancePlan = plan))
        save(3, me, readable, goals = setOf(goal))
        save(4, other, foreign, goals = setOf(goal))
        save(5, me, readable)

        assertThat(serviceRepository.countByGoalId(goal.id)).isEqualTo(2)
        assertThat(serviceRepository.countByGoalId(unused.id)).isZero()
    }

    @Test
    fun countsServicesOutsideAPeriodIncludingTheLastDay() {
        save(3, me, readable)
        save(4, me, readable)
        save(5, me, readable)
        val day = { d: Int -> LocalDate.of(2026, 2, d) }

        assertThat(serviceRepository.countByAssistancePlanIdOutsidePeriod(plan.id, day(4).atStartOfDay(), day(4).plusDays(1).atStartOfDay())).isEqualTo(2)
        assertThat(serviceRepository.countByAssistancePlanIdOutsidePeriod(plan.id, day(3).atStartOfDay(), day(5).plusDays(1).atStartOfDay())).isZero()
    }

    private fun save(day: Int, employee: Employee, institution: Institution, vararg categories: Category, goals: Set<Goal> = emptySet()) {
        serviceRepository.save(
            Service(
                start = LocalDateTime.of(2026, 2, day, 9, 0), end = LocalDateTime.of(2026, 2, day, 10, 0), minutes = 60,
                title = "E$day", content = "", client = client, employee = employee, institution = institution,
                hourType = hourType, assistancePlan = plan, categorys = categories.toMutableSet(), goals = goals.toMutableSet()
            )
        )
    }
}
