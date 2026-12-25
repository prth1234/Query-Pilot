import { useState, useRef, useEffect } from 'react'
import './QueryPilot.css'

const API_BASE = 'http://localhost:8000'

/**
 * QueryPilot – AI-powered SQL assistant panel.
 *
 * Props:
 *   currentQuery   – the SQL currently in the editor
 *   schema         – { tables: [...] } for context
 *   onAccept(sql)  – called when user accepts a suggestion
 *   onClose()      – called to dismiss the panel
 *   layout         – 'inline' | 'floating' | 'docked' (presentation only)
 *   mode/onModeChange – display-mode switcher shown in the header
 *   onMinimize     – when provided, shows a minimize button (floating/docked)
 *   initialSession/onSessionChange – lift session state so switching
 *                    inline/floating/docked or minimizing keeps prompt + suggestion
 *   resolveCurrentQuery – freshest editor SQL getter (floating/docked shells)
 *   onHeaderPointerDown – drag handler hook used by the floating shell
 */
export function QueryPilotModeControls({ mode, onModeChange, onClose }) {
    return (
        <div className="qp-inline-controls">
            {onModeChange && (
                <div className="qp-mode-toggle" role="group" aria-label="Query Pilot display mode">
                    {[
                        { value: 'inline', label: 'Inline' },
                        { value: 'floating', label: 'Float' },
                        { value: 'docked', label: 'Dock' },
                    ].map(m => (
                        <button
                            key={m.value}
                            type="button"
                            className={`qp-mode-btn ${mode === m.value ? 'active' : ''}`}
                            onClick={() => onModeChange(m.value)}
                            title={`Show Query Pilot ${m.label.toLowerCase()}`}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>
            )}
            <button type="button" className="qp-close-btn" onClick={onClose} title="Close Query Pilot">✕</button>
        </div>
    )
}

function QueryPilot({ currentQuery, schema, onAccept, onClose, layout = 'inline', mode, onModeChange, onMinimize, showHeader = true, initialSession, onSessionChange, resolveCurrentQuery, onHeaderPointerDown }) {
    const [prompt, setPrompt] = useState(initialSession?.prompt || '')
    const [suggestion, setSuggestion] = useState(initialSession?.suggestion || null)
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState(initialSession?.error || null)
    const [diffLines, setDiffLines] = useState(initialSession?.diffLines || [])
    const textareaRef = useRef(null)
    const composerFieldRef = useRef(null)
    const abortControllerRef = useRef(null)

    // Keep the lifted session in sync so remounting in another mode restores it
    useEffect(() => {
        onSessionChange?.({ prompt, suggestion, diffLines, error, isLoading })
    }, [prompt, suggestion, diffLines, error, isLoading, onSessionChange])

    // Auto-focus the textarea
    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.focus()
        }
    }, [])

    // Track whether the CSS-grid auto-growing composer field is multiline
    // so the pill switches to a rounded rect and anchors the send button bottom-right.
    useEffect(() => {
        const field = composerFieldRef.current
        if (!field) return
        const update = () => {
            field.closest('.qp-composer')?.classList.toggle('is-multiline', field.offsetHeight > 24)
        }
        update()
        if (typeof ResizeObserver === 'undefined') return
        const ro = new ResizeObserver(update)
        ro.observe(field)
        return () => ro.disconnect()
    }, [])

    // Build schema context string
    const buildSchemaContext = () => {
        if (!schema?.tables?.length) return ''
        const tableLines = schema.tables.map(t => {
            const cols = t.columns?.map(c => `${c.name} ${c.type}`).join(', ') || ''
            return `  ${t.name}(${cols})`
        })
        return `Database schema:\n${tableLines.join('\n')}\n\n`
    }

    const callLLM = async (systemPrompt, userPrompt, signal) => {
        const response = await fetch(`${API_BASE}/api/query-pilot`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ system_prompt: systemPrompt, user_prompt: userPrompt }),
            signal,
        })
        if (!response.ok) {
            const err = await response.json().catch(() => ({ detail: 'LLM request failed' }))
            throw new Error(err.detail || 'LLM request failed')
        }
        const data = await response.json()
        return data.sql
    }

    const extractSQL = (text) => {
        // strip markdown code fences if present
        const fenceMatch = text.match(/```(?:sql)?\s*([\s\S]*?)```/i)
        if (fenceMatch) return fenceMatch[1].trim()
        return text.trim()
    }

    const computeDiff = (original, suggested) => {
        const origLines = original.split('\n')
        const suggLines = suggested.split('\n')

        // Simple LCS-based diff
        const m = origLines.length
        const n = suggLines.length

        // Build LCS table
        const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
        for (let i = 1; i <= m; i++) {
            for (let j = 1; j <= n; j++) {
                if (origLines[i - 1] === suggLines[j - 1]) {
                    dp[i][j] = dp[i - 1][j - 1] + 1
                } else {
                    dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1])
                }
            }
        }

        // Backtrack to find diff
        const result = []
        let i = m, j = n
        while (i > 0 || j > 0) {
            if (i > 0 && j > 0 && origLines[i - 1] === suggLines[j - 1]) {
                result.unshift({ type: 'unchanged', text: origLines[i - 1] })
                i--; j--
            } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
                result.unshift({ type: 'added', text: suggLines[j - 1] })
                j--
            } else {
                result.unshift({ type: 'removed', text: origLines[i - 1] })
                i--
            }
        }
        return result
    }

    const handleStop = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort()
            abortControllerRef.current = null
        }
        setIsLoading(false)
    }

    const handleRun = async () => {
        if (!prompt.trim()) return
        const intent = prompt
        setPrompt('')
        setError(null)
        setIsLoading(true)
        setSuggestion(null)

        const controller = new AbortController()
        abortControllerRef.current = controller

        try {
            const liveQuery = resolveCurrentQuery ? resolveCurrentQuery() : currentQuery
            const hasQuery = Boolean(liveQuery && liveQuery.trim())
            const schemaCtx = buildSchemaContext()
            
            const systemPrompt = `You are an elite SQL Database Architect and helpful Query Pilot AI advisor.
Your goal is to assist with SQL tasks—debugging, generation, and optimizing—while also answering general technical questions about databases.

${schemaCtx ? `STRICT SCHEMA CONTEXT:\n${schemaCtx}` : ''}

CRITICAL RULES:
1. ALWAYS prioritize answering the User's explicit intent. 
2. If the user asks a general question, provides advice, or says hi, answer them first.
3. ALL conversational text MUST be prefixed with '# ' (standard SQL comment).
4. If providing code, only return raw, executable SQL (e.g., SELECT ...).
5. DO NOT use markdown code blocks (\`\`\`). Only return plain text (where comments start with #).
6. IF you are fixing/optimizing a query, only return the corrected SQL (plus any advice as '#' comments).`
            
            const userPrompt = `USER INTENT: ${intent}
${hasQuery ? `\nCURRENT SQL IN EDITOR:\n${liveQuery}` : ''}`

            const raw = await callLLM(systemPrompt, userPrompt, controller.signal)
            const sql = extractSQL(raw)
            setSuggestion(sql)
            setDiffLines(computeDiff(liveQuery || '', sql))
        } catch (e) {
            if (e.name === 'AbortError') {
                setPrompt(current => (current ? current : intent))
                return
            }
            setError(e.message)
            setPrompt(current => (current ? current : intent))
        } finally {
            if (abortControllerRef.current === controller) {
                abortControllerRef.current = null
                setIsLoading(false)
            }
        }
    }

    const handleAccept = () => {
        if (suggestion) {
            onAccept(suggestion)
            setSuggestion(null)
            setPrompt('')
        }
    }

    const handleReject = () => {
        setSuggestion(null)
        setDiffLines([])
    }

    const suggestions = currentQuery && currentQuery.trim()
        ? ['Explain this query', 'Optimize this query', 'Add a LIMIT clause', 'Rewrite this using CTEs']
        : ['List all tables', 'Show the schema of the main tables', 'Count rows per table', 'Write an example JOIN query']

    const handleKeyDown = (e) => {
        // Enter sends, Shift + Enter creates new line
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleRun()
        }
    }

    return (
        <div className={`qp-panel qp-panel--${layout}`}>
            {/* Header */}
            {showHeader && (
            <div className="qp-header" onPointerDown={onHeaderPointerDown}>
                <div className="qp-header-left">
                    {layout === 'floating' && (
                        <div className="qp-drag-grip" aria-hidden="true" title="Drag to move">
                            {Array.from({ length: 6 }, (_, i) => <span key={i} />)}
                        </div>
                    )}
                </div>
                <div className="qp-header-right">
                    {onModeChange && (
                        <div className="qp-mode-toggle" role="group" aria-label="Query Pilot display mode">
                            {[
                                { value: 'inline', label: 'Inline' },
                                { value: 'floating', label: 'Float' },
                                { value: 'docked', label: 'Dock' },
                            ].map(m => (
                                <button
                                    key={m.value}
                                    type="button"
                                    className={`qp-mode-btn ${(mode || layout) === m.value ? 'active' : ''}`}
                                    onClick={() => onModeChange(m.value)}
                                    title={`Show Query Pilot ${m.label.toLowerCase()}`}
                                >
                                    {m.label}
                                </button>
                            ))}
                        </div>
                    )}
                    {onMinimize && (
                        <button className="qp-close-btn" onClick={onMinimize} title="Minimize Query Pilot">−</button>
                    )}
                    <button className="qp-close-btn" onClick={onClose} title="Close Query Pilot">✕</button>
                </div>
            </div>
            )}

            {/* Input area — pill composer with send inside */}
            <div className="qp-input-section">
                <div className="qp-composer-wrap">
                    <div className="qp-composer-glow" aria-hidden="true" />
                    <div className="qp-composer">
                        <div
                            ref={composerFieldRef}
                            className="qp-composer-field"
                            data-replicated-value={prompt}
                        >
                            <textarea
                                ref={textareaRef}
                                className="qp-magic-textarea"
                                placeholder={currentQuery && currentQuery.trim() ? "Describe how to optimize or fix the current query..." : "Describe the SQL to generate (e.g., Get all active users)..."}
                                value={prompt}
                                onChange={e => setPrompt(e.target.value)}
                                onKeyDown={handleKeyDown}
                                rows={1}
                            />
                        </div>
                        <button
                            type="button"
                            className={`qp-send-btn${isLoading ? ' is-stop' : ''}`}
                            onClick={isLoading ? handleStop : handleRun}
                            disabled={!isLoading && (!prompt.trim() && (!currentQuery || !currentQuery.trim()))}
                            title={isLoading ? "Stop generating" : "Run Query Pilot"}
                            aria-label={isLoading ? "Stop generating" : "Run Query Pilot"}
                        >
                            {isLoading ? (
                                <svg
                                    width="12"
                                    height="12"
                                    viewBox="0 0 12 12"
                                    fill="currentColor"
                                    aria-hidden="true"
                                >
                                    <rect x="2" y="2" width="8" height="8" rx="2" />
                                </svg>
                            ) : (
                                <svg
                                    width="18"
                                    height="18"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="4.2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                >
                                    <path d="M12 19V5" />
                                    <path d="M5.5 11.5 12 5l6.5 6.5" />
                                </svg>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Error */}
            {error && (
                <div className="qp-error">
                    <span className="qp-error-icon">⚠</span>
                    <span>{error}</span>
                </div>
            )}

            {/* Suggestion CTAs (floating/docked empty state) */}
            {layout !== 'inline' && !suggestion && !isLoading && !prompt && (
                <div className="qp-suggestions">
                    <span className="qp-suggestions-label">Try asking</span>
                    <div className="qp-suggestions-list">
                        {suggestions.map(s => (
                            <button
                                key={s}
                                type="button"
                                className="qp-suggestion-chip"
                                onClick={() => {
                                    setPrompt(s)
                                    textareaRef.current?.focus()
                                }}
                            >
                                {s}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Diff / Result / Chat Bubble */}
            {suggestion && (
                <div className="qp-result">
                    {/* If more than 50% lines are comments or has no SQL keywords, treat as message */}
                    {suggestion && (suggestion.split('\n').filter(l => l.trim().startsWith('#')).length / suggestion.split('\n').filter(l => l.trim() !== '').length > 0.5 || !suggestion.match(/SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP/i)) ? (
                        <div className="qp-chat-bubble">
                            <div className="qp-chat-content">
                                {suggestion.split('\n').map((l, idx) => (
                                    <div key={idx} style={{ marginBottom: idx === suggestion.split('\n').length - 1 ? 0 : 2 }}>
                                        {l.replace(/^#\s*/, '')}
                                    </div>
                                ))}
                            </div>
                            <div className="qp-chat-actions">
                                <button className="qp-action-btn reject" onClick={handleReject}>Dismiss</button>
                                <button className="qp-action-btn accept" onClick={handleAccept}>Add to Editor</button>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="qp-result-header">
                                <div className="qp-result-title">
                                    <span className="qp-result-icon">◈</span>
                                    AI Suggestion
                                </div>
                                <div className="qp-result-actions">
                                    <button className="qp-action-btn reject" onClick={handleReject}>✕ Reject</button>
                                    <button className="qp-action-btn accept" onClick={handleAccept}>✓ Accept</button>
                                </div>
                            </div>
                            <div className="qp-diff-view">
                                {diffLines.map((line, idx) => (
                                    <div key={idx} className={`qp-diff-line ${line.type}`}>
                                        <div className="qp-diff-indicator">
                                            {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                                        </div>
                                        <div className="qp-diff-text">{line.text}</div>
                                    </div>
                                ))}
                            </div>
                            <div className="qp-legend">
                                <span className="qp-legend-item removed"><span className="qp-dot red" />Removed</span>
                                <span className="qp-legend-item added"><span className="qp-dot green" />Added</span>
                                <span className="qp-legend-hint">⌘ + Enter to accept</span>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* Loading skeleton */}
            {isLoading && !suggestion && (
                <div className="qp-skeleton">
                    <div className="qp-skeleton-bar" style={{ width: '80%' }} />
                    <div className="qp-skeleton-bar" style={{ width: '60%' }} />
                    <div className="qp-skeleton-bar" style={{ width: '70%' }} />
                    <div className="qp-skeleton-bar" style={{ width: '50%' }} />
                    <div className="qp-skeleton-label">
                        <span className="qp-spinner" /> Thinking
                    </div>
                </div>
            )}
        </div>
    )
}

export default QueryPilot
