import { setupServer } from 'msw/node'

/** MSW-Server fuer Tests; Handler pro Test mit `server.use(...)` ergaenzen. */
export const server = setupServer()
