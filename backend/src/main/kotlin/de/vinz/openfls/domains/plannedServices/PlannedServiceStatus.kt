package de.vinz.openfls.domains.plannedServices

/** „Verpasst“ ist kein Status: Es wird aus OPEN und einem Ende in der Vergangenheit abgeleitet. */
enum class PlannedServiceStatus { OPEN, TAKEN_OVER, CANCELLED }
