package de.vinz.openfls.domains.assistancePlans.repository

import de.vinz.openfls.domains.assistancePlans.entity.AssistancePlanSettings
import org.springframework.data.repository.CrudRepository

interface AssistancePlanSettingsRepository : CrudRepository<AssistancePlanSettings, Long>
