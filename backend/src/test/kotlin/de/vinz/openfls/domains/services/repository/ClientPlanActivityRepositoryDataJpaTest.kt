package de.vinz.openfls.domains.services.repository

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanRepository
import de.vinz.openfls.domains.categories.entity.CategoryTemplate
import de.vinz.openfls.domains.categories.repository.CategoryTemplateRepository
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.clients.repository.ClientRepository
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.employees.repository.EmployeeRepository
import de.vinz.openfls.domains.evaluations.entity.Evaluation
import de.vinz.openfls.domains.evaluations.repository.EvaluationRepository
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

/** Ziele und Team der Klient:innen-Übersicht: Zählung nur über sichtbare Leistungen, Evaluation je Ziel die jüngste. */
@DataJpaTest
class ClientPlanActivityRepositoryDataJpaTest {

    @Autowired lateinit var serviceRepository: ServiceRepository
    @Autowired lateinit var assistancePlanRepository: AssistancePlanRepository
    @Autowired lateinit var clientRepository: ClientRepository
    @Autowired lateinit var employeeRepository: EmployeeRepository
    @Autowired lateinit var institutionRepository: InstitutionRepository
    @Autowired lateinit var categoryTemplateRepository: CategoryTemplateRepository
    @Autowired lateinit var sponsorRepository: SponsorRepository
    @Autowired lateinit var hourTypeRepository: HourTypeRepository
    @Autowired lateinit var goalRepository: GoalRepository
    @Autowired lateinit var evaluationRepository: EvaluationRepository

    private lateinit var readable: Institution
    private lateinit var foreign: Institution
    private lateinit var client: Client
    private lateinit var me: Employee
    private lateinit var colleague: Employee
    private lateinit var stranger: Employee
    private lateinit var plan: AssistancePlan
    private lateinit var hourType: HourType
    private lateinit var goalA: Goal
    private lateinit var goalB: Goal

    @BeforeEach
    fun setUp() {
        readable = institutionRepository.save(Institution(name = "Lesbar", email = "a@b.c", phonenumber = "1"))
        foreign = institutionRepository.save(Institution(name = "Fremd", email = "d@e.f", phonenumber = "2"))
        val template = categoryTemplateRepository.save(CategoryTemplate(title = "T", description = "", withoutClient = false))
        val sponsor = sponsorRepository.save(Sponsor(name = "Sponsor"))
        hourType = hourTypeRepository.save(HourType(title = "Fachleistung", price = 1.0))
        client = clientRepository.save(Client(firstName = "Max", lastName = "Mustermann", institution = readable, categoryTemplate = template))
        me = employeeRepository.save(Employee(firstname = "Anna", lastname = "Ich"))
        colleague = employeeRepository.save(Employee(firstname = "Ben", lastname = "Kollege"))
        stranger = employeeRepository.save(Employee(firstname = "Cem", lastname = "Fremd"))
        plan = assistancePlanRepository.save(
            AssistancePlan(start = LocalDate.of(2026, 1, 1), end = LocalDate.of(2026, 12, 31), client = client, sponsor = sponsor, institution = readable)
        )
        goalA = goalRepository.save(Goal(title = "A", assistancePlan = plan, institution = readable))
        goalB = goalRepository.save(Goal(title = "B", assistancePlan = plan, institution = readable))
    }

    @Test
    fun findTeam_groupsByEmployeeAndHidesForeignInstitutions() {
        save(1, me, readable)
        save(2, me, readable)
        save(3, colleague, readable)
        save(4, stranger, foreign)

        val team = serviceRepository.findTeamByAssistancePlanId(plan.id!!, me.id!!, listOf(readable.id!!), false)

        assertThat(team.map { it.lastName }).containsExactlyInAnyOrder("Ich", "Kollege")
        val own = team.single { it.employeeId == me.id!! }
        assertThat(own.serviceCount).isEqualTo(2)
        assertThat(own.lastStart).isEqualTo(LocalDateTime.of(2026, 2, 2, 9, 0))
    }

    @Test
    fun findTeam_ownEntriesStayVisibleInForeignInstitution_andAdminSeesAll() {
        save(1, me, foreign)
        save(2, stranger, foreign)

        assertThat(serviceRepository.findTeamByAssistancePlanId(plan.id!!, me.id!!, listOf(-1L), false).map { it.employeeId })
            .containsExactly(me.id!!)
        assertThat(serviceRepository.findTeamByAssistancePlanId(plan.id!!, me.id!!, listOf(-1L), true)).hasSize(2)
    }

    @Test
    fun findGoalUsage_countsServicesPerGoalAndCountVisibleCountsAll() {
        save(1, me, readable, goalA)
        save(2, me, readable, goalA, goalB)
        save(3, me, readable)
        save(4, stranger, foreign, goalA)

        val usage = serviceRepository.findGoalUsageByAssistancePlanId(plan.id!!, me.id!!, listOf(readable.id!!), false).associateBy { it.goalId }

        assertThat(usage[goalA.id!!]!!.serviceCount).isEqualTo(2)
        assertThat(usage[goalA.id!!]!!.lastStart).isEqualTo(LocalDateTime.of(2026, 2, 2, 9, 0))
        assertThat(usage[goalB.id!!]!!.serviceCount).isEqualTo(1)
        assertThat(serviceRepository.countVisibleByAssistancePlanId(plan.id!!, me.id!!, listOf(readable.id!!), false)).isEqualTo(3)
    }

    @Test
    fun findGoalEvaluations_returnsNewestFirstPerGoal() {
        evaluationRepository.save(Evaluation(date = LocalDate.of(2026, 1, 10), content = "alt", goal = goalA))
        evaluationRepository.save(Evaluation(date = LocalDate.of(2026, 3, 10), content = "neu", approved = true, goal = goalA))
        evaluationRepository.save(Evaluation(date = LocalDate.of(2026, 2, 10), content = "B", goal = goalB))

        val rows = evaluationRepository.findGoalEvaluationDtosByGoalIds(listOf(goalA.id!!, goalB.id!!))

        assertThat(rows.first { it.goalId == goalA.id!! }.date).isEqualTo(LocalDate.of(2026, 3, 10))
        assertThat(rows).hasSize(3)
    }

    @Test
    fun findGoalDtos_returnsGoalsOfThePlanOnly() {
        assertThat(goalRepository.findGoalDtosByAssistancePlanId(plan.id!!).map { it.title }).containsExactly("A", "B")
        assertThat(goalRepository.findGoalDtosByAssistancePlanId(plan.id!! + 999)).isEmpty()
    }

    private fun save(day: Int, employee: Employee, institution: Institution, vararg goals: Goal) {
        serviceRepository.save(
            Service(
                start = LocalDateTime.of(2026, 2, day, 9, 0), end = LocalDateTime.of(2026, 2, day, 10, 0), minutes = 60,
                title = "E$day", content = "", client = client, employee = employee, institution = institution,
                hourType = hourType, assistancePlan = plan, goals = goals.toMutableSet()
            )
        )
    }
}
