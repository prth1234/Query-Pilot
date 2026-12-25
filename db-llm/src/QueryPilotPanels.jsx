import { useEffect, useRef, useState } from 'react'
import QueryPilot from './QueryPilot'
import { useQueryPilot } from './queryPilotHook'
import queryPilotLogo from './assets/query-pilot-logo.png'

const FLOAT_GEOM_KEY = 'queryPilotFloatingGeom'
const DOCK_WIDTH_KEY = 'queryPilotDockWidth'

function loadGeom() {
    try {
        const saved = JSON.parse(localStorage.getItem(FLOAT_GEOM_KEY))
        if (saved && saved.width && saved.height) return saved
    } catch { /* fall through to default */ }
    const width = Math.min(400, window.innerWidth - 32)
    const height = Math.min(560, window.innerHeight - 32)
    return {
        width,
        height,
        x: Math.max(8, window.innerWidth - width - 16),
        y: Math.max(8, window.innerHeight - height - 16),
    }
}

function clampGeom(g) {
    const maxX = Math.max(8, window.innerWidth - 120)
    const maxY = Math.max(8, window.innerHeight - 80)
    return {
        width: Math.min(Math.max(g.width, 320), window.innerWidth - 16),
        height: Math.min(Math.max(g.height, 360), window.innerHeight - 16),
        x: Math.min(Math.max(g.x, 8), maxX),
        y: Math.min(Math.max(g.y, 8), maxY),
    }
}

// Binds the active cell (from context) to the shared QueryPilot core.
function ConnectedQueryPilot({ layout, onHeaderPointerDown }) {
    const qp = useQueryPilot()
    const api = qp.getCellApi(qp.activeCellId)
    if (!api) return null

    const cellId = qp.activeCellId
    return (
        <QueryPilot
            key={cellId}
            layout={layout}
            mode={qp.mode}
            onModeChange={qp.setMode}
            onMinimize={layout === 'inline' ? undefined : () => qp.setMinimized(true)}
            onHeaderPointerDown={layout === 'floating' ? onHeaderPointerDown : undefined}
            targetLabel={api.label}
            currentQuery={api.getQuery()}
            schema={api.getSchema()}
            resolveCurrentQuery={api.getQuery}
            initialSession={qp.getSession(cellId)}
            onSessionChange={(session) => qp.saveSession(cellId, session)}
            onAccept={(sql) => {
                api.applySql(sql)
                qp.clearSession(cellId)
                qp.close()
            }}
            onClose={qp.close}
        />
    )
}

function Launcher() {
    const qp = useQueryPilot()
    return (
        <button
            type="button"
            className="qp-launcher"
            onClick={() => qp.setMinimized(false)}
            title="Open Query Pilot (Cmd/Ctrl+J)"
        >
            <img src={queryPilotLogo} alt="" className="qp-launcher-logo" />
            <span>Query Pilot</span>
        </button>
    )
}

function useEscapeClose() {
    const { activeCellId, minimized, close } = useQueryPilot()
    useEffect(() => {
        if (!activeCellId || minimized) return
        const onKeyDown = (e) => {
            if (e.key === 'Escape') close()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [activeCellId, minimized, close])
}

export function FloatingQueryPilot() {
    const qp = useQueryPilot()
    const [geom, setGeom] = useState(loadGeom)
    const dragRef = useRef(null)
    useEscapeClose()

    useEffect(() => {
        localStorage.setItem(FLOAT_GEOM_KEY, JSON.stringify(geom))
    }, [geom])

    useEffect(() => {
        const onResize = () => setGeom(g => clampGeom(g))
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
    }, [])

    const startDrag = (e) => {
        if (e.target.closest('button')) return
        e.preventDefault()
        dragRef.current = { startX: e.clientX, startY: e.clientY, origin: geom }
        const onMove = (moveEvent) => {
            const o = dragRef.current.origin
            setGeom(clampGeom({
                ...o,
                x: o.x + (moveEvent.clientX - dragRef.current.startX),
                y: o.y + (moveEvent.clientY - dragRef.current.startY),
            }))
        }
        const onUp = () => {
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('pointerup', onUp)
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
    }

    const startResize = (e) => {
        e.preventDefault()
        e.stopPropagation()
        dragRef.current = { startX: e.clientX, startY: e.clientY, origin: geom }
        const onMove = (moveEvent) => {
            const o = dragRef.current.origin
            setGeom(clampGeom({
                ...o,
                width: o.width + (moveEvent.clientX - dragRef.current.startX),
                height: o.height + (moveEvent.clientY - dragRef.current.startY),
            }))
        }
        const onUp = () => {
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('pointerup', onUp)
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
    }

    if (!qp.activeCellId) return null

    return (
        <>
            {qp.minimized && <Launcher />}
            <div
                className="qp-floating"
                style={{
                    display: qp.minimized ? 'none' : 'flex',
                    left: geom.x,
                    top: geom.y,
                    width: geom.width,
                    height: geom.height,
                }}
            >
                <ConnectedQueryPilot layout="floating" onHeaderPointerDown={startDrag} />
                <div className="qp-resize-handle" onPointerDown={startResize} title="Resize" />
            </div>
        </>
    )
}

export function DockedQueryPilot() {
    const qp = useQueryPilot()
    const [width, setWidth] = useState(() => {
        const saved = parseInt(localStorage.getItem(DOCK_WIDTH_KEY), 10)
        return Number.isFinite(saved) ? Math.min(Math.max(saved, 300), 640) : 384
    })
    useEscapeClose()

    useEffect(() => {
        localStorage.setItem(DOCK_WIDTH_KEY, String(width))
    }, [width])

    // Docked is in-flow: shrink the workspace by the dock width instead of
    // overlaying it. The workspace container picks this variable up in CSS.
    useEffect(() => {
        if (qp.activeCellId && !qp.minimized) {
            document.documentElement.style.setProperty('--qp-dock-width', `${width}px`)
        } else {
            document.documentElement.style.setProperty('--qp-dock-width', '0px')
        }
        return () => document.documentElement.style.removeProperty('--qp-dock-width')
    }, [width, qp.activeCellId, qp.minimized])

    const startResize = (e) => {
        e.preventDefault()
        const startX = e.clientX
        const startWidth = width
        const onMove = (moveEvent) => {
            const next = startWidth + (startX - moveEvent.clientX)
            setWidth(Math.min(Math.max(next, 300), Math.max(300, window.innerWidth - 200)))
        }
        const onUp = () => {
            window.removeEventListener('pointermove', onMove)
            window.removeEventListener('pointerup', onUp)
        }
        window.addEventListener('pointermove', onMove)
        window.addEventListener('pointerup', onUp)
    }

    if (!qp.activeCellId) return null

    return (
        <>
            {qp.minimized && <Launcher />}
            <div
                className={`qp-docked${qp.minimized ? ' qp-docked--minimized' : ''}`}
                style={{ width }}
            >
                <div className="qp-dock-resize" onPointerDown={startResize} title="Resize panel" />
                <ConnectedQueryPilot layout="docked" />
            </div>
        </>
    )
}

export default function QueryPilotShells() {
    const qp = useQueryPilot()
    if (!qp || qp.mode === 'inline' || !qp.activeCellId) return null
    return qp.mode === 'floating' ? <FloatingQueryPilot /> : <DockedQueryPilot />
}
