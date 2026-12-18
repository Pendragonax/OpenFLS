package de.vinz.openfls.domains.institutions

import jakarta.persistence.EntityManagerFactory
import de.vinz.openfls.testsupport.QueryCounter
import de.vinz.openfls.domains.institutions.service.InstitutionLookupService
import de.vinz.openfls.domains.employees.repository.EmployeeRepository
import de.vinz.openfls.domains.employees.entity.Employee
import de.vinz.openfls.domains.permissions.entity.PermissionKey
import de.vinz.openfls.domains.institutions.dto.InstitutionCreateRequest
import de.vinz.openfls.domains.institutions.dto.InstitutionPermissionRequest
import de.vinz.openfls.domains.institutions.dto.InstitutionUpdateRequest
import de.vinz.openfls.domains.institutions.dto.InstitutionCreateResult
import de.vinz.openfls.domains.institutions.dto.InstitutionUpdateResult
import de.vinz.openfls.domains.institutions.entity.Institution
import de.vinz.openfls.domains.institutions.service.InstitutionService
import de.vinz.openfls.domains.institutions.repository.InstitutionRepository
import de.vinz.openfls.domains.permissions.entity.Permission
import de.vinz.openfls.domains.permissions.repository.PermissionRepository
import de.vinz.openfls.domains.permissions.service.PermissionService
import de.vinz.openfls.domains.employees.service.EmployeeAccessService
import de.vinz.openfls.domains.employees.service.EmployeeService
import de.vinz.openfls.domains.employees.service.UnprofessionalService
import de.vinz.openfls.domains.sponsors.service.SponsorService
import de.vinz.openfls.testsupport.TestBeans
import org.assertj.core.api.Assertions.assertThat
import de.vinz.openfls.domains.institutions.dto.InstitutionAllocationSettingsUpdateRequest
import de.vinz.openfls.domains.institutions.dto.InstitutionAllocationSettingsUpdateResult
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager
import org.springframework.context.annotation.Import

@DataJpaTest
@Import(
    InstitutionService::class,
    InstitutionLookupService::class,
    PermissionService::class,
    EmployeeService::class,
    EmployeeAccessService::class,
    UnprofessionalService::class,
    SponsorService::class,
    TestBeans::class
)
class InstitutionServiceDataJpaTest {

    @Autowired
    lateinit var institutionService: InstitutionService

    @Autowired
    lateinit var institutionRepository: InstitutionRepository

    @Autowired
    lateinit var permissionRepository: PermissionRepository

    @Autowired
    lateinit var employeeRepository: EmployeeRepository

    @Autowired
    lateinit var entityManager: TestEntityManager

    @Autowired
    lateinit var entityManagerFactory: EntityManagerFactory

    @Test
    fun create_validRequest_persistsInstitutionAndPermissions() {
        // Given
        val employee1 = employeeRepository.save(Employee(firstname = "Max", lastname = "One"))
        val employee2 = employeeRepository.save(Employee(firstname = "Max", lastname = "Two"))
        val request = InstitutionCreateRequest(
            name = "Inst",
            email = "a@b.c",
            phonenumber = "123",
            permissions = listOf(
                InstitutionPermissionRequest(employeeId = employee1.id!!, readEntries = true),
                InstitutionPermissionRequest(employeeId = employee2.id!!, writeEntries = true)
            )
        )

        // When
        val result = (institutionService.create(request) as InstitutionCreateResult.Success).response

        // Then
        entityManager.flush()
        entityManager.clear()
        val saved = institutionRepository.findAll().toList()
        assertThat(saved).hasSize(1)
        val permissions = saved.first().permissions.toList()
        assertThat(permissions).hasSize(2)
        assertThat(permissions.first { it.id.employeeId == employee1.id }.readEntries).isTrue
        assertThat(permissions.first { it.id.employeeId == employee2.id }.writeEntries).isTrue
        assertThat(result.permissions.map { it.employeeId }).containsExactlyInAnyOrder(employee1.id, employee2.id)
        assertThat(result.permissions).allMatch { it.institutionId == result.id }
    }

    @Test
    fun create_unknownEmployee_returnsEmployeeNotFoundAndPersistsNothing() {
        // Given
        val request = InstitutionCreateRequest(
            name = "Inst",
            permissions = listOf(InstitutionPermissionRequest(employeeId = 9999, readEntries = true))
        )

        // When
        val result = institutionService.create(request)

        // Then
        assertThat(result).isEqualTo(InstitutionCreateResult.EmployeeNotFound)
        assertThat(institutionRepository.count()).isZero()
    }

    @Test
    fun update_unknownEmployee_returnsEmployeeNotFoundAndKeepsTheInstitution() {
        // Given
        val institution = institutionRepository.save(Institution(name = "Old", email = "a@b.c", phonenumber = "1"))
        val request = InstitutionUpdateRequest(
            id = institution.id!!,
            name = "New",
            permissions = listOf(InstitutionPermissionRequest(employeeId = 9999, readEntries = true))
        )

        // When
        val result = institutionService.update(request)

        // Then
        assertThat(result).isEqualTo(InstitutionUpdateResult.EmployeeNotFound)
        entityManager.flush()
        entityManager.clear()
        assertThat(institutionRepository.findById(institution.id!!).get().name).isEqualTo("Old")
    }

    @Test
    fun update_missingInstitution_returnsNotFound() {
        // Given
        val request = InstitutionUpdateRequest(id = 9999, name = "Missing")

        // When
        val result = institutionService.update(request)

        // Then
        assertThat(result).isEqualTo(InstitutionUpdateResult.NotFound)
    }

    @Test
    fun update_existingInstitution_updatesFieldsAndSynchronizesPermissions() {
        // Given
        val kept = employeeRepository.save(Employee(firstname = "Max", lastname = "Kept"))
        val removed = employeeRepository.save(Employee(firstname = "Max", lastname = "Removed"))
        val added = employeeRepository.save(Employee(firstname = "Max", lastname = "Added"))
        val institution = institutionRepository.save(Institution(name = "Old", email = "o@o.de", phonenumber = "1"))
        savePermission(kept, institution, read = true)
        savePermission(removed, institution, write = true)
        entityManager.flush()
        entityManager.clear()

        val request = InstitutionUpdateRequest(
            id = institution.id!!,
            name = "New",
            email = "n@n.de",
            phonenumber = "2",
            permissions = listOf(
                InstitutionPermissionRequest(employeeId = kept.id!!, readEntries = false, changeInstitution = true),
                InstitutionPermissionRequest(employeeId = added.id!!, affiliated = true)
            )
        )

        // When
        val result = institutionService.update(request) as InstitutionUpdateResult.Success

        // Then
        entityManager.flush()
        entityManager.clear()
        val saved = institutionRepository.findById(institution.id!!).get()
        assertThat(saved.name).isEqualTo("New")
        assertThat(saved.phonenumber).isEqualTo("2")
        val permissions = saved.permissions.toList()
        assertThat(permissions.map { it.id.employeeId }).containsExactlyInAnyOrder(kept.id, added.id)
        assertThat(permissions.first { it.id.employeeId == kept.id }.readEntries).isFalse
        assertThat(permissions.first { it.id.employeeId == kept.id }.changeInstitution).isTrue
        assertThat(permissions.first { it.id.employeeId == added.id }.affiliated).isTrue
        assertThat(result.response.permissions.map { it.employeeId }).containsExactlyInAnyOrder(kept.id, added.id)
    }

    @Test
    fun getAll_returnsFlatInstitutionsSortedByName() {
        // Given
        institutionRepository.save(Institution(name = "Beta"))
        institutionRepository.save(Institution(name = "Alpha"))

        // When
        val result = institutionService.getAll()

        // Then
        assertThat(result.map { it.name }).containsExactly("Alpha", "Beta")
    }

    @Test
    fun getAllWithPermissions_includesPermissions() {
        // Given
        val employee = employeeRepository.save(Employee(firstname = "Max", lastname = "One"))
        val institution = institutionRepository.save(Institution(name = "Inst"))
        savePermission(employee, institution, read = true)
        entityManager.flush()
        entityManager.clear()

        // When
        val result = institutionService.getAllWithPermissions()

        // Then
        assertThat(result.single().permissions.single().readEntries).isTrue
    }

    @Test
    fun getWithPermissionsById_missingInstitution_returnsNull() {
        assertThat(institutionService.getWithPermissionsById(9999)).isNull()
    }

    @Test
    fun getEntityById_existingInstitution_returnsEntity() {
        // Given
        val institution = institutionRepository.save(Institution(name = "Inst"))

        // When / Then
        assertThat(institutionService.getEntityById(institution.id!!)).isEqualTo(institution)
    }

    private fun savePermission(
        employee: Employee,
        institution: Institution,
        read: Boolean = false,
        write: Boolean = false
    ) {
        permissionRepository.save(
            Permission(
                id = PermissionKey(employeeId = employee.id, institutionId = institution.id),
                employee = employee,
                institution = institution,
                readEntries = read,
                writeEntries = write
            )
        )
    }

    @Test
    fun getAllWithPermissions_loadsPermissionsWithAConstantNumberOfQueries() {
        // Given
        val employeeIds = (1..2).map { employeeRepository.save(Employee(firstname = "Max", lastname = "E$it")).id!! }
        repeat(3) { createInstitution(it, employeeIds) }
        entityManager.flush()
        entityManager.clear()
        val queryCounter = QueryCounter(entityManagerFactory)
        val queriesForFewInstitutions = queryCounter.count { institutionService.getAllWithPermissions() }

        repeat(17) { createInstitution(it + 3, employeeIds) }
        entityManager.flush()
        entityManager.clear()

        // When
        val queriesForManyInstitutions = queryCounter.count { institutionService.getAllWithPermissions() }

        // Then
        assertThat(queriesForManyInstitutions).isEqualTo(queriesForFewInstitutions)
    }

    private fun createInstitution(index: Int, employeeIds: List<Long>) {
        institutionService.create(
            InstitutionCreateRequest(
                name = "Inst $index",
                email = "a@b.c",
                phonenumber = "1",
                permissions = employeeIds.map { InstitutionPermissionRequest(employeeId = it, readEntries = true) }
            )
        )
    }

    @Test
    fun getAllocationSettingsById_newInstitution_hasDefaults() {
        val institution = institutionRepository.save(Institution(name = "Inst"))
        entityManager.flush()
        entityManager.clear()

        val settings = institutionService.getAllocationSettingsById(institution.id!!)!!

        assertThat(settings.enabled).isTrue()
        assertThat(settings.factorEnabled).isTrue()
        assertThat(settings.plannedVacationDays).isEqualTo(30)
        assertThat(settings.plannedSickDays).isEqualTo(15)
        assertThat(settings.thresholdMinutes).isEqualTo(30)
        assertThat(settings.coverageThresholdMinutes).isEqualTo(30)
    }

    @Test
    fun getAllocationSettingsById_unknownInstitution_returnsNull() {
        assertThat(institutionService.getAllocationSettingsById(9999)).isNull()
    }

    @Test
    fun updateAllocationSettings_persistsAllValues() {
        val institution = institutionRepository.save(Institution(name = "Inst"))

        val result = institutionService.updateAllocationSettings(
            institution.id!!,
            InstitutionAllocationSettingsUpdateRequest(
                enabled = false, factorEnabled = false, plannedVacationDays = 28, plannedSickDays = 10, thresholdMinutes = 45,
                coverageThresholdMinutes = 20
            )
        )

        assertThat(result).isInstanceOf(InstitutionAllocationSettingsUpdateResult.Success::class.java)
        entityManager.flush()
        entityManager.clear()
        val saved = institutionRepository.findById(institution.id!!).get()
        assertThat(saved.allocationEnabled).isFalse()
        assertThat(saved.allocationFactorEnabled).isFalse()
        assertThat(saved.allocationPlannedVacationDays).isEqualTo(28)
        assertThat(saved.allocationPlannedSickDays).isEqualTo(10)
        assertThat(saved.allocationThresholdMinutes).isEqualTo(45)
        assertThat(saved.allocationCoverageThresholdMinutes).isEqualTo(20)
    }

    @Test
    fun updateAllocationSettings_absenceDaysNotBelowWorkdays_isRejectedAndKeepsValues() {
        val institution = institutionRepository.save(Institution(name = "Inst"))

        val result = institutionService.updateAllocationSettings(
            institution.id!!, InstitutionAllocationSettingsUpdateRequest(plannedVacationDays = 200, plannedSickDays = 100)
        )

        assertThat(result).isInstanceOf(InstitutionAllocationSettingsUpdateResult.TooManyAbsenceDays::class.java)
        assertThat(institutionRepository.findById(institution.id!!).get().allocationPlannedVacationDays).isEqualTo(30)
    }

    @Test
    fun updateAllocationSettings_unknownInstitution_returnsNotFound() {
        assertThat(institutionService.updateAllocationSettings(9999, InstitutionAllocationSettingsUpdateRequest()))
            .isEqualTo(InstitutionAllocationSettingsUpdateResult.NotFound)
    }
}
