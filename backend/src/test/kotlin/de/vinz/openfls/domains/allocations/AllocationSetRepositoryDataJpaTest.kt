package de.vinz.openfls.domains.allocations

import de.vinz.openfls.domains.allocations.entity.AllocationSet
import de.vinz.openfls.domains.allocations.entity.AllocationShare
import de.vinz.openfls.domains.allocations.repository.AllocationSetRepository
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager
import java.time.LocalDate

@DataJpaTest
class AllocationSetRepositoryDataJpaTest {

    @Autowired
    lateinit var repository: AllocationSetRepository

    @Autowired
    lateinit var entityManager: TestEntityManager

    private fun saveSet(planId: Long, validFrom: LocalDate, vararg shares: Pair<Long, Int>): AllocationSet {
        val set = AllocationSet(assistancePlanId = planId, validFrom = validFrom)
        shares.forEach { set.shares.add(AllocationShare(allocationSet = set, employeeId = it.first, percent = it.second)) }
        return repository.save(set)
    }

    @Test
    fun findAllByAssistancePlanIds_returnsSetsWithSharesOrderedByValidFrom() {
        saveSet(1, LocalDate.of(2026, 5, 1), 8L to 100)
        saveSet(1, LocalDate.of(2026, 1, 1), 7L to 60, 8L to 40)
        saveSet(2, LocalDate.of(2026, 2, 1), 7L to 100)
        saveSet(3, LocalDate.of(2026, 2, 1), 7L to 100)
        entityManager.flush()
        entityManager.clear()

        val result = repository.findAllByAssistancePlanIds(listOf(1, 2))

        assertThat(result.map { it.assistancePlanId to it.validFrom }).containsExactly(
            1L to LocalDate.of(2026, 1, 1), 2L to LocalDate.of(2026, 2, 1), 1L to LocalDate.of(2026, 5, 1)
        )  // Reihenfolge nach Beginn, nicht nach Plan
    }

    @Test
    fun findAllByAssistancePlanIds_loadsSharesWithoutFurtherQueries() {
        saveSet(1, LocalDate.of(2026, 1, 1), 7L to 60, 8L to 40)
        entityManager.flush()
        entityManager.clear()

        val set = repository.findAllByAssistancePlanIds(listOf(1)).single()
        entityManager.clear() // Shares sind schon geladen und nicht mehr lazy

        assertThat(set.shares.map { it.employeeId to it.percent }).containsExactlyInAnyOrder(7L to 60, 8L to 40)
    }

    @Test
    fun findAssistancePlanIdsByEmployeeId_returnsEachPlanOnceEvenWithSeveralSets() {
        saveSet(1, LocalDate.of(2026, 1, 1), 7L to 100)
        saveSet(1, LocalDate.of(2026, 5, 1), 7L to 50, 8L to 50)
        saveSet(2, LocalDate.of(2026, 1, 1), 8L to 100)
        entityManager.flush()
        entityManager.clear()

        assertThat(repository.findAssistancePlanIdsByEmployeeId(7)).containsExactly(1L)
        assertThat(repository.findAssistancePlanIdsByEmployeeId(8)).containsExactlyInAnyOrder(1L, 2L)
        assertThat(repository.findAssistancePlanIdsByEmployeeId(99)).isEmpty()
    }

    @Test
    fun removingAndChangingSharesInPlace_persistsOnFlush() {
        val set = saveSet(1, LocalDate.of(2026, 1, 1), 7L to 60, 8L to 40)
        entityManager.flush()
        entityManager.clear()

        val loaded = repository.findAllByAssistancePlanIds(listOf(1)).single()
        loaded.shares.removeIf { it.employeeId == 8L }
        loaded.shares.single().percent = 100
        repository.save(loaded)
        entityManager.flush()
        entityManager.clear()

        val reloaded = repository.findAllByAssistancePlanIds(listOf(1)).single()
        assertThat(reloaded.id).isEqualTo(set.id)
        assertThat(reloaded.shares.map { it.employeeId to it.percent }).containsExactly(7L to 100)
    }
}
