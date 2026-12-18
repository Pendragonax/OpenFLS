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
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import java.time.LocalDateTime

/** Die Wochenplanung der Zuteilungen liest Dauer je Hilfeplan und Mitarbeiter:in, nie Inhalte. */
@DataJpaTest
class ServiceCoverageRepositoryDataJpaTest {

    @Autowired lateinit var serviceRepository: ServiceRepository
    @Autowired lateinit var assistancePlanRepository: AssistancePlanRepository
    @Autowired lateinit var clientRepository: ClientRepository
    @Autowired lateinit var employeeRepository: EmployeeRepository
    @Autowired lateinit var institutionRepository: InstitutionRepository
    @Autowired lateinit var categoryTemplateRepository: CategoryTemplateRepository
    @Autowired lateinit var hourTypeRepository: HourTypeRepository

    @Test
    fun minutesWithEmployee_returnsOnlyTheGivenPlansInTheGivenPeriod() {
        val institution = institutionRepository.save(Institution(name = "A", email = "a@b.c", phonenumber = "1"))
        val template = categoryTemplateRepository.save(CategoryTemplate(title = "T", description = "", withoutClient = false))
        val client = clientRepository.save(Client(firstName = "Max", lastName = "Muster", categoryTemplate = template, institution = institution))
        val me = employeeRepository.save(Employee(firstname = "Ich", lastname = "Selbst"))
        val hourType = hourTypeRepository.save(HourType(title = "FLS", price = 1.0))
        val plan = assistancePlanRepository.save(AssistancePlan(client = client, institution = institution))
        val otherPlan = assistancePlanRepository.save(AssistancePlan(client = client, institution = institution))
        fun save(start: LocalDateTime, minutes: Int, forPlan: AssistancePlan) = serviceRepository.save(
            Service(
                start = start, end = start.plusMinutes(minutes.toLong()), minutes = minutes, title = "T", content = "geheim", client = client,
                employee = me, institution = institution, hourType = hourType, assistancePlan = forPlan
            )
        )
        save(LocalDateTime.of(2026, 5, 4, 0, 0), 60, plan)
        save(LocalDateTime.of(2026, 5, 10, 22, 0), 90, plan)
        save(LocalDateTime.of(2026, 5, 11, 0, 0), 30, plan)
        save(LocalDateTime.of(2026, 5, 5, 9, 0), 45, otherPlan)

        val result = serviceRepository.findMinutesWithEmployeeByAssistancePlanIdsAndStartBetween(
            listOf(plan.id), LocalDateTime.of(2026, 5, 4, 0, 0), LocalDateTime.of(2026, 5, 11, 0, 0)
        )

        assertThat(result.map { it.minutes }).containsExactlyInAnyOrder(60, 90)
        assertThat(result.map { it.employeeId }.toSet()).containsExactly(me.id)
        assertThat(result.map { it.assistancePlanId }.toSet()).containsExactly(plan.id)
    }
}
