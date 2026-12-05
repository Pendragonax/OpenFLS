package de.vinz.openfls.domains.assistancePlans

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlan
import de.vinz.openfls.domains.assistancePlans.repository.AssistancePlanRepository
import de.vinz.openfls.domains.clients.entity.Client
import de.vinz.openfls.domains.clients.repository.ClientRepository
import de.vinz.openfls.domains.evaluations.repository.EvaluationRepository
import de.vinz.openfls.domains.goals.repository.GoalRepository
import de.vinz.openfls.domains.hourCorridors.repository.HourCorridorRepository
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.repository.InstitutionRepository
import de.vinz.openfls.domains.services.repository.ServiceRepository
import de.vinz.openfls.domains.sponsors.entity.Sponsor
import de.vinz.openfls.domains.sponsors.repository.SponsorRepository
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager

/** Ohne Kaskade löscht kein Eltern-Objekt abhängige Daten mit; die Zähl-Abfragen des Löschschutzes sehen sie. */
@DataJpaTest
class DeleteProtectionDataJpaTest {
    @Autowired lateinit var em: TestEntityManager
    @Autowired lateinit var institutions: InstitutionRepository
    @Autowired lateinit var sponsors: SponsorRepository
    @Autowired lateinit var clients: ClientRepository
    @Autowired lateinit var plans: AssistancePlanRepository
    @Autowired lateinit var services: ServiceRepository
    @Autowired lateinit var goals: GoalRepository
    @Autowired lateinit var evaluations: EvaluationRepository
    @Autowired lateinit var corridors: HourCorridorRepository

    private fun plan(): Triple<Institution, Sponsor, Client> {
        val institution = em.persist(Institution(name = "Nord"))
        val sponsor = em.persist(Sponsor(name = "Amt"))
        val client = em.persist(Client(firstName = "Max", lastName = "Muster"))
        em.persist(AssistancePlan(client = client, sponsor = sponsor, institution = institution))
        em.flush()
        em.clear()
        return Triple(institution, sponsor, client)
    }

    @Test
    fun countQueries_seeTheDependentPlan_andNothingElse() {
        val (institution, sponsor, client) = plan()
        val planId = plans.findByClientId(client.id).single().id

        assertThat(plans.countByInstitutionId(institution.id!!)).isEqualTo(1)
        assertThat(plans.countBySponsorId(sponsor.id)).isEqualTo(1)
        assertThat(plans.countByClientId(client.id)).isEqualTo(1)
        assertThat(services.countByInstitutionId(institution.id!!)).isZero()
        assertThat(services.countByHourTypeId(1)).isZero()
        assertThat(goals.countByInstitutionId(institution.id!!)).isZero()
        assertThat(goals.countHoursByHourTypeId(1)).isZero()
        assertThat(plans.countHoursByHourTypeId(1)).isZero()
        assertThat(evaluations.countByAssistancePlanId(planId)).isZero()
        assertThat(corridors.countByHourTypeId(1)).isZero()
        assertThat(clients.countByCategoryTemplateId(1)).isZero()
    }

    @Test
    fun deletingParentsWithPlans_isRefusedByTheDatabase_planStays() {
        val (institution, sponsor, client) = plan()

        listOf<() -> Unit>(
            { institutions.deleteById(institution.id!!); em.flush() },
            { sponsors.deleteById(sponsor.id); em.flush() },
            { clients.deleteById(client.id); em.flush() }
        ).forEach { delete ->
            assertThatThrownBy(delete).isInstanceOf(Exception::class.java)
            em.clear()
        }
        assertThat(plans.findByClientId(client.id)).hasSize(1)
    }
}
