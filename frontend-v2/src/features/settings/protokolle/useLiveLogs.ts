import { Client } from '@stomp/stompjs'
import { useEffect, useRef, useState } from 'react'
import { getToken } from '@/auth/tokenStorage'
import type { LogEntry } from './api'

export type LiveState = 'off' | 'connecting' | 'connected'

function webSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/api/ws`
}

/**
 * Live-Protokoll per STOMP-WebSocket (`/topic/admin/logs`). Verbindet nur, solange `enabled` gilt,
 * und baut bei Abbruch automatisch neu auf. Fehlerhafte Nachrichten beenden die Verbindung nicht.
 */
export function useLiveLogs(enabled: boolean, onEntry: (entry: LogEntry) => void): LiveState {
  const [connected, setConnected] = useState(false)
  const handler = useRef(onEntry)
  useEffect(() => {
    handler.current = onEntry
  })

  useEffect(() => {
    if (!enabled) return
    const client = new Client({
      webSocketFactory: () => new WebSocket(webSocketUrl()),
      connectHeaders: { Authorization: `Bearer ${getToken()}` },
      reconnectDelay: 5000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        setConnected(true)
        client.subscribe('/topic/admin/logs', (message) => {
          try {
            handler.current(JSON.parse(message.body) as LogEntry)
          } catch {
            // Eine fehlerhafte Nachricht darf die Live-Verbindung nicht beenden.
          }
        })
      },
      onWebSocketClose: () => setConnected(false),
    })
    client.activate()
    return () => {
      setConnected(false)
      void client.deactivate()
    }
  }, [enabled])

  return !enabled ? 'off' : connected ? 'connected' : 'connecting'
}
