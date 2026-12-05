package de.vinz.openfls.domains.clients.dto

/** Ob sich eine Hochrechnung erstellen ließ; sonst nennt der Wert den Grund. */
enum class ClientProjectionAvailability {
    AVAILABLE,
    NO_RUNNING_PLAN,
    /** Noch keine abgeschlossene Woche im Zeitraum, aus der sich ein Tempo ableiten ließe. */
    TOO_LITTLE_DATA
}
