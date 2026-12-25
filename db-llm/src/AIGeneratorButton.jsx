import React from 'react'
import queryPilotLogo from './assets/query-pilot-logo.png'
import AuroraText from './magic/AuroraText'
import LineShadowText from './magic/LineShadowText'
import './AIGeneratorButton.css'

function AIGeneratorButton({ onClick, isGenerating, disabled = true }) {
    const isOn = Boolean(isGenerating)
    return (
        <button
            className={`ai-generator-button ${isOn ? 'active generating' : ''} ${disabled ? 'disabled' : ''}`}
            onClick={disabled ? null : onClick}
            disabled={disabled}
            aria-pressed={isOn}
            title={disabled ? "Query Pilot - Coming Soon" : isOn ? "Query Pilot is on — click to close" : "Generate SQL with AI"}
        >
            <div className="ai-button-content">
                <img src={queryPilotLogo} alt="Query Pilot" style={{ width: 16, height: 16, opacity: disabled ? 0.5 : 1 }} />
                <span className="ai-button-words">
                    <AuroraText>Query</AuroraText>
                    <LineShadowText>Pilot</LineShadowText>
                </span>
                {isOn && <span className="ai-status-dot" aria-label="Query Pilot is on" />}
            </div>
        </button>
    )
}

export default AIGeneratorButton
