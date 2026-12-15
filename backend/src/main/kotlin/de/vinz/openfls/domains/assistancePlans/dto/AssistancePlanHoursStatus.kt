package de.vinz.openfls.domains.assistancePlans.dto

/**
 * Einordnung der geleisteten Stunden im Zeitraum: feste Pläne [OK] ab 95 % der bewilligten Stunden
 * ([WARNING] ab 90 %, sonst [OFF]), Korridor-Pläne [OK] innerhalb des Korridors, sonst [OFF].
 * [NONE], wenn keine Stunden bewilligt sind.
 */
enum class AssistancePlanHoursStatus { OK, WARNING, OFF, NONE }
