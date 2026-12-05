package de.vinz.openfls.domains.documents.dto

/** Zustand des Krisenplans einer Klient:in. [NONE] gilt für archivierte Klient:innen, für die kein Handlungsbedarf besteht. */
enum class CrisisPlanStatus {
    CURRENT,
    REVIEW_DUE,
    MISSING,
    NONE
}
