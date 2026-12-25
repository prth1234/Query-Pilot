import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { QueryPilotContext } from './queryPilotHook'

const MODE_KEY = 'queryPilotMode'
const OPEN_KEY = 'queryPilotOpenCellId'
const MINIMIZED_KEY = 'queryPilotMinimized'
const MODES = ['inline', 'floating', 'docked']

export function QueryPilotProvider({ children }) {
    const [mode, setModeState] = useState(() => {
        const saved = localStorage.getItem(MODE_KEY)
        return MODES.includes(saved) ? saved : 'inline'
    })
    const [activeCellId, setActiveCellId] = useState(() => localStorage.getItem(OPEN_KEY) || null)
    const [minimized, setMinimized] = useState(() => localStorage.getItem(MINIMIZED_KEY) === '1')
    const [, setRegistryVersion] = useState(0)

    // Persist on/off (+ minimized) so a refresh restores the panel as it was
    useEffect(() => {
        if (activeCellId) {
            localStorage.setItem(OPEN_KEY, activeCellId)
        } else {
            localStorage.removeItem(OPEN_KEY)
        }
    }, [activeCellId])

    useEffect(() => {
        if (minimized) {
            localStorage.setItem(MINIMIZED_KEY, '1')
        } else {
            localStorage.removeItem(MINIMIZED_KEY)
        }
    }, [minimized])

    // id -> ref object: { current: { label, getQuery, getSchema, applySql } }
    const cellsRef = useRef(new Map())
    // id -> { prompt, suggestion, diffLines, error, isLoading } (survives mode switches / minimize)
    const sessionsRef = useRef(new Map())
    const lastCellIdRef = useRef(null)

    const setMode = useCallback((next) => {
        if (!MODES.includes(next)) return
        localStorage.setItem(MODE_KEY, next)
        setModeState(next)
        setMinimized(false)
    }, [])

    const registerCell = useCallback((id, apiRef) => {
        const isNew = !cellsRef.current.has(id)
        cellsRef.current.set(id, apiRef)
        if (isNew) setRegistryVersion(v => v + 1)
    }, [])

    const unregisterCell = useCallback((id) => {
        // Intentionally do NOT clear activeCellId here: StrictMode remounts in
        // dev would wipe a restored (persisted) open panel on every refresh.
        // A stale id is harmless — shells/inline render nothing until a cell
        // with that id is mounted and registered again.
        if (cellsRef.current.delete(id)) {
            setRegistryVersion(v => v + 1)
        }
    }, [])

    const getCellApi = useCallback((id) => cellsRef.current.get(id)?.current || null, [])

    const openForCell = useCallback((id) => {
        lastCellIdRef.current = id
        setActiveCellId(id)
        setMinimized(false)
    }, [])

    const close = useCallback(() => {
        setActiveCellId(null)
        setMinimized(false)
    }, [])

    const toggleForCell = useCallback((id) => {
        if (activeCellId === id) {
            if (minimized) {
                setMinimized(false)
            } else {
                setActiveCellId(null)
            }
            return
        }
        lastCellIdRef.current = id
        setMinimized(false)
        setActiveCellId(id)
    }, [activeCellId, minimized])

    const getSession = useCallback((id) => sessionsRef.current.get(id) || null, [])
    const saveSession = useCallback((id, session) => {
        sessionsRef.current.set(id, session)
    }, [])
    const clearSession = useCallback((id) => {
        sessionsRef.current.delete(id)
    }, [])

    // Cmd/Ctrl+J toggles the panel for the last-used cell
    useEffect(() => {
        const onKeyDown = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
                e.preventDefault()
                if (activeCellId) {
                    close()
                } else if (lastCellIdRef.current && cellsRef.current.has(lastCellIdRef.current)) {
                    openForCell(lastCellIdRef.current)
                }
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [activeCellId, close, openForCell])

    const value = useMemo(() => ({
        mode,
        setMode,
        activeCellId,
        minimized,
        setMinimized,
        registerCell,
        unregisterCell,
        getCellApi,
        openForCell,
        close,
        toggleForCell,
        getSession,
        saveSession,
        clearSession,
    }), [mode, activeCellId, minimized, setMode, registerCell, unregisterCell, getCellApi, openForCell, close, toggleForCell, getSession, saveSession, clearSession])

    return <QueryPilotContext.Provider value={value}>{children}</QueryPilotContext.Provider>
}

export default QueryPilotProvider
