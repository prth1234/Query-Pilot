import { createContext, useContext } from 'react'

export const QueryPilotContext = createContext(null)

export function useQueryPilot() {
    return useContext(QueryPilotContext)
}
