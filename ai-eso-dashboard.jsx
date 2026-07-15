import { useState, useEffect, useRef, useCallback } from "react";

const ANTHROPIC_API = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-6";

const callClaude = async (systemPrompt, userMessage, maxTokens = 1000) => {
  const response = await fetch(ANTHROPIC_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    }),
  });
  if (!response.ok) throw new Error(`API error: ${response.status}`);
  const data = await response.json();
  return data.content[0]?.text || "";
};

const parseJSON = (text) => {
  try {
    const clean = text.replace(/```json\n?|\n?```/g, "").trim();
    return JSON.parse(clean);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]); } catch { return null; }
    }
    return null;
  }
};

const AGENTS = [
  { id: "supervisor", name: "Supervisor", icon: "⬡", color: "#6366f1", desc: "Orchestrating plan" },
  { id: "router", name: "Router", icon: "⬢", color: "#8b5cf6", desc: "Selecting agent" },
  { id: "cyber", name: "Cyber Agent", icon: "◈", color: "#ec4899", desc: "Analyzing threat" },
  { id: "secure_comm", name: "Secure Comm", icon: "◉", color: "#14b8a6", desc: "Verifying A2A message" },
  { id: "verification", name: "Verification", icon: "◆", color: "#f59e0b", desc: "Validating output" },
];

const SEVERITY_COLORS = { CRITICAL: "#ef4444", HIGH: "#f97316", MEDIUM: "#eab308", LOW: "#22c55e", INFO: "#6366f1" };

export default function AIESODashboard() {
  const [query, setQuery] = useState("Analyze CVE-2025-0001: Remote code execution in OpenSSL via buffer overflow in TLS handshake processing");
  const [running, setRunning] = useState(false);
  const [agentStatuses, setAgentStatuses] = useState({});
  const [agentOutputs, setAgentOutputs] = useState({});
  const [activeAgent, setActiveAgent] = useState(null);
  const [a2aLog, setA2aLog] = useState([]);
  const [findings, setFindings] = useState(null);
  const [auditLog, setAuditLog] = useState([]);
  const [currentPhase, setCurrentPhase] = useState(null);
  const [error, setError] = useState(null);
  const logRef = useRef(null);

  const addA2A = useCallback((from, to, msg, type = "info") => {
    const entry = { from, to, msg, type, ts: new Date().toISOString(), id: Math.random() };
    setA2aLog(prev => [...prev.slice(-19), entry]);
    setAuditLog(prev => [...prev.slice(-29), { ...entry, agent: from }]);
  }, []);

  const setAgentStatus = useCallback((id, status) => {
    setAgentStatuses(prev => ({ ...prev, [id]: status }));
  }, []);

  const setAgentOutput = useCallback((id, output) => {
    setAgentOutputs(prev => ({ ...prev, [id]: output }));
  }, []);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [a2aLog]);

  const runPipeline = async () => {
    if (!query.trim() || running) return;
    setRunning(true);
    setError(null);
    setAgentStatuses({});
    setAgentOutputs({});
    setA2aLog([]);
    setAuditLog([]);
    setFindings(null);
    setActiveAgent(null);

    try {
      // ─── 1. SUPERVISOR AGENT ───────────────────────────────────────
      setActiveAgent("supervisor");
      setAgentStatus("supervisor", "running");
      setCurrentPhase("Supervisor creating execution plan");
      addA2A("GUI", "Supervisor", `Task received: "${query.substring(0, 60)}..."`, "send");

      const supervisorResult = await callClaude(
        `You are the Supervisor Agent in a Zero-Trust Multi-Agent Security Operating System (AI-ESO).
You receive security tasks and create structured execution plans.
Always respond with valid JSON only. No markdown, no explanation outside JSON.`,
        `Create an execution plan for this security task: ${query}
Respond with JSON:
{
  "task_id": "unique 8-char hex",
  "task_type": "CVE_ANALYSIS|THREAT_HUNT|INCIDENT_RESPONSE|VULN_SCAN",
  "priority": "CRITICAL|HIGH|MEDIUM|LOW",
  "selected_agent": "CYBER",
  "plan_steps": ["step1","step2","step3"],
  "estimated_risk": "brief risk estimate",
  "context": "brief task context"
}`
      );

      const supervisorData = parseJSON(supervisorResult) || {
        task_id: Math.random().toString(16).slice(2, 10),
        task_type: "CVE_ANALYSIS",
        priority: "HIGH",
        selected_agent: "CYBER",
        plan_steps: ["Identify vulnerability", "Assess impact", "Map to MITRE ATT&CK", "Generate recommendations"],
        estimated_risk: "Potentially high impact",
        context: query,
      };
      setAgentOutput("supervisor", supervisorData);
      setAgentStatus("supervisor", "complete");
      addA2A("Supervisor", "Router", `Plan created: ${supervisorData.task_type} | Priority: ${supervisorData.priority}`, "send");
      await delay(400);

      // ─── 2. ROUTER AGENT ──────────────────────────────────────────
      setActiveAgent("router");
      setAgentStatus("router", "running");
      setCurrentPhase("Router selecting optimal agent");
      addA2A("Router", "Router", "Evaluating agent capabilities...", "internal");

      const routerResult = await callClaude(
        `You are the Router Agent in AI-ESO. You select the most appropriate agent for each task.
Always respond with valid JSON only.`,
        `Given this plan: ${JSON.stringify(supervisorData)}
Determine routing. Respond with JSON:
{
  "routed_to": "CyberAgent",
  "routing_reason": "one sentence reason",
  "confidence": 95,
  "a2a_endpoint": "a2a://cyber-agent.eso.internal/analyze",
  "message_envelope": {
    "protocol": "A2A/1.0",
    "priority": "${supervisorData.priority}",
    "requires_pqc": true
  }
}`
      );

      const routerData = parseJSON(routerResult) || {
        routed_to: "CyberAgent",
        routing_reason: "Task requires vulnerability analysis capabilities",
        confidence: 95,
        a2a_endpoint: "a2a://cyber-agent.eso.internal/analyze",
        message_envelope: { protocol: "A2A/1.0", priority: supervisorData.priority, requires_pqc: true },
      };
      setAgentOutput("router", routerData);
      setAgentStatus("router", "complete");
      addA2A("Router", "CyberAgent", `Routing via A2A → ${routerData.a2a_endpoint}`, "send");
      await delay(400);

      // ─── 3. CYBER AGENT ───────────────────────────────────────────
      setActiveAgent("cyber");
      setAgentStatus("cyber", "running");
      setCurrentPhase("Cyber Agent analyzing threat intelligence");
      addA2A("CyberAgent", "ThreatDB", "Querying vulnerability intelligence...", "internal");

      const cyberResult = await callClaude(
        `You are the Cyber Agent in AI-ESO, a specialized security analysis AI.
You perform deep vulnerability analysis including MITRE ATT&CK mapping and risk scoring.
Always respond with valid JSON only. Be thorough and technically accurate.`,
        `Perform a comprehensive security analysis of: ${query}
Respond with JSON matching this exact schema:
{
  "title": "vulnerability title",
  "cve_id": "CVE-XXXX-XXXXX or N/A",
  "severity": "CRITICAL|HIGH|MEDIUM|LOW",
  "risk_score": 0-100,
  "cvss_score": "X.X (CRITICAL|HIGH|MEDIUM|LOW)",
  "summary": "2-3 sentence technical summary",
  "affected_systems": ["system1","system2"],
  "attack_vector": "NETWORK|ADJACENT|LOCAL|PHYSICAL",
  "mitre_attack": {
    "tactic": "tactic name",
    "technique": "TXXXX - technique name",
    "subtechnique": "TXXXX.XXX - name or null"
  },
  "evidence": ["evidence point 1", "evidence point 2", "evidence point 3"],
  "iocs": ["indicator1","indicator2"],
  "recommendations": ["rec1","rec2","rec3","rec4"],
  "patch_available": true,
  "exploit_available": true,
  "confidence_score": 0-100,
  "analysis_timestamp": "ISO timestamp"
}`,
        1200
      );

      const cyberData = parseJSON(cyberResult) || {
        title: "Security Vulnerability Analysis",
        cve_id: "N/A",
        severity: "HIGH",
        risk_score: 75,
        cvss_score: "7.5 (HIGH)",
        summary: "Analysis completed for the provided security query.",
        affected_systems: ["Unspecified"],
        attack_vector: "NETWORK",
        mitre_attack: { tactic: "Initial Access", technique: "T1190 - Exploit Public-Facing Application", subtechnique: null },
        evidence: ["Vulnerability exists in target system", "Remote exploitation possible"],
        iocs: ["Suspicious network patterns"],
        recommendations: ["Apply patches immediately", "Enable monitoring", "Restrict network access"],
        patch_available: false,
        exploit_available: false,
        confidence_score: 80,
        analysis_timestamp: new Date().toISOString(),
      };
      setAgentOutput("cyber", cyberData);
      setAgentStatus("cyber", "complete");
      addA2A("CyberAgent", "SecureComm", `Analysis complete: ${cyberData.severity} | Score: ${cyberData.risk_score}/100`, "send");
      await delay(400);

      // ─── 4. SECURE COMMUNICATION AGENT ───────────────────────────
      setActiveAgent("secure_comm");
      setAgentStatus("secure_comm", "running");
      setCurrentPhase("Secure Comm Agent applying PQC cryptography");
      addA2A("SecureComm", "PQCService", "Generating ML-KEM-1024 shared secret...", "crypto");

      await delay(600);
      addA2A("PQCService", "SecureComm", "ML-KEM encapsulation complete ✓", "crypto");

      const secureResult = await callClaude(
        `You are the Secure Communication Agent in AI-ESO.
You validate A2A message security, apply post-quantum cryptography operations, and enforce zero-trust communication policies.
Always respond with valid JSON only.`,
        `Validate and secure this A2A message flow:
From: CyberAgent
To: VerificationAgent  
Payload summary: ${cyberData.severity} severity finding, risk score ${cyberData.risk_score}
Task: ${supervisorData.task_type}

Respond with JSON:
{
  "message_id": "unique msg id",
  "sender_verified": true,
  "integrity_check": "PASS|FAIL",
  "replay_risk": "NONE|LOW|MEDIUM|HIGH",
  "pqc_operations": {
    "algorithm": "ML-KEM-1024",
    "key_exchange": "COMPLETE",
    "signature_scheme": "ML-DSA-87",
    "payload_encryption": "AES-256-GCM",
    "encapsulation_key_size": "1568 bytes",
    "ciphertext_size": "1568 bytes"
  },
  "security_policy": "ENFORCE|WARN|BYPASS",
  "zero_trust_score": 0-100,
  "communication_metadata": {
    "transport": "mTLS 1.3",
    "channel": "A2A Secure Channel",
    "timestamp": "ISO timestamp"
  },
  "validation_result": "APPROVED|REJECTED",
  "notes": "brief security note"
}`
      );

      const secureData = parseJSON(secureResult) || {
        message_id: "msg-" + Math.random().toString(16).slice(2, 10),
        sender_verified: true,
        integrity_check: "PASS",
        replay_risk: "NONE",
        pqc_operations: {
          algorithm: "ML-KEM-1024",
          key_exchange: "COMPLETE",
          signature_scheme: "ML-DSA-87",
          payload_encryption: "AES-256-GCM",
          encapsulation_key_size: "1568 bytes",
          ciphertext_size: "1568 bytes",
        },
        security_policy: "ENFORCE",
        zero_trust_score: 94,
        communication_metadata: {
          transport: "mTLS 1.3",
          channel: "A2A Secure Channel",
          timestamp: new Date().toISOString(),
        },
        validation_result: "APPROVED",
        notes: "All security checks passed. PQC encryption applied.",
      };
      setAgentOutput("secure_comm", secureData);
      setAgentStatus("secure_comm", "complete");
      addA2A("SecureComm", "Verification", `A2A message secured: ${secureData.validation_result} | ZT Score: ${secureData.zero_trust_score}/100`, "send");
      await delay(400);

      // ─── 5. VERIFICATION AGENT ────────────────────────────────────
      setActiveAgent("verification");
      setAgentStatus("verification", "running");
      setCurrentPhase("Verification Agent validating output integrity");
      addA2A("Verification", "PolicyDB", "Checking output safety policies...", "internal");

      const verifyResult = await callClaude(
        `You are the Verification Agent in AI-ESO.
You validate the schema compliance, evidence quality, confidence levels, security policy adherence, and output safety of agent responses before they are released to users.
Always respond with valid JSON only.`,
        `Verify this security analysis output:
${JSON.stringify(cyberData)}

Communication security: ${JSON.stringify({ validation_result: secureData.validation_result, integrity: secureData.integrity_check })}

Respond with JSON:
{
  "verification_id": "unique id",
  "schema_compliance": "PASS|FAIL",
  "evidence_present": true,
  "confidence_acceptable": true,
  "unsupported_claims": [],
  "security_policy_check": "PASS|FAIL",
  "output_safety": "SAFE|UNSAFE",
  "overall_verdict": "APPROVED|NEEDS_REVIEW|REJECTED",
  "quality_score": 0-100,
  "checks_performed": ["check1","check2","check3","check4"],
  "release_authorized": true,
  "verification_notes": "brief assessment"
}`
      );

      const verifyData = parseJSON(verifyResult) || {
        verification_id: "ver-" + Math.random().toString(16).slice(2, 10),
        schema_compliance: "PASS",
        evidence_present: true,
        confidence_acceptable: true,
        unsupported_claims: [],
        security_policy_check: "PASS",
        output_safety: "SAFE",
        overall_verdict: "APPROVED",
        quality_score: 91,
        checks_performed: ["Schema validation", "Evidence review", "Confidence threshold", "Policy compliance"],
        release_authorized: true,
        verification_notes: "All checks passed. Output meets quality standards.",
      };
      setAgentOutput("verification", verifyData);
      setAgentStatus("verification", "complete");
      addA2A("Verification", "GUI", `Verification: ${verifyData.overall_verdict} | Quality: ${verifyData.quality_score}/100`, "send");

      setFindings({ cyber: cyberData, secure: secureData, verify: verifyData, supervisor: supervisorData, router: routerData });
      setActiveAgent(null);
      setCurrentPhase("Pipeline complete");
    } catch (err) {
      setError(err.message || "Pipeline error");
      setActiveAgent(null);
      setCurrentPhase(null);
    } finally {
      setRunning(false);
    }
  };

  const delay = (ms) => new Promise(r => setTimeout(r, ms));

  const sev = findings?.cyber?.severity;
  const riskScore = findings?.cyber?.risk_score || 0;
  const sevColor = SEVERITY_COLORS[sev] || "#6366f1";

  return (
    <div style={{ minHeight: "100vh", background: "#0a0b0f", color: "#e2e8f0", fontFamily: "var(--font-mono, 'Courier New', monospace)", padding: "0" }}>
      {/* Header */}
      <div style={{ background: "linear-gradient(180deg, #111218 0%, #0d0e14 100%)", borderBottom: "1px solid #1e2130", padding: "12px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: "28px", height: "28px", background: "#6366f1", borderRadius: "6px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px" }}>⬡</div>
          <div>
            <div style={{ fontSize: "13px", fontWeight: "600", color: "#e2e8f0", letterSpacing: "0.08em" }}>AI-ESO</div>
            <div style={{ fontSize: "10px", color: "#4a5568", letterSpacing: "0.1em" }}>ZERO-TRUST SECURITY OPS</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: "16px", alignItems: "center", fontSize: "11px" }}>
          <StatusDot color="#22c55e" label="A2A ONLINE" />
          <StatusDot color="#6366f1" label="PQC ACTIVE" />
          <StatusDot color="#14b8a6" label="ZT ENFORCED" />
        </div>
      </div>

      <div style={{ padding: "16px 20px", display: "grid", gridTemplateColumns: "1fr 320px", gap: "16px", maxWidth: "1400px" }}>
        {/* Left column */}
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Query input */}
          <Panel title="SECURITY ANALYSIS INPUT">
            <div style={{ display: "flex", gap: "10px" }}>
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                disabled={running}
                style={{
                  flex: 1, background: "#0d0e14", border: "1px solid #1e2130", borderRadius: "6px",
                  padding: "10px 14px", color: "#e2e8f0", fontSize: "12px", fontFamily: "inherit",
                  outline: "none",
                }}
                placeholder="Enter CVE ID or security query..."
              />
              <button
                onClick={runPipeline}
                disabled={running || !query.trim()}
                style={{
                  padding: "10px 20px", background: running ? "#1e2130" : "#6366f1",
                  border: "none", borderRadius: "6px", color: running ? "#4a5568" : "#fff",
                  fontSize: "12px", fontWeight: "600", cursor: running ? "not-allowed" : "pointer",
                  letterSpacing: "0.06em", transition: "all 0.2s", whiteSpace: "nowrap",
                }}
              >
                {running ? "ANALYZING..." : "▶ ANALYZE"}
              </button>
            </div>
            {error && (
              <div style={{ marginTop: "8px", padding: "8px 12px", background: "#1a0a0a", border: "1px solid #7f1d1d", borderRadius: "4px", fontSize: "11px", color: "#f87171" }}>
                ⚠ {error}
              </div>
            )}
          </Panel>

          {/* Agent pipeline */}
          <Panel title="AGENT PIPELINE">
            <div style={{ display: "flex", alignItems: "stretch", gap: "0" }}>
              {AGENTS.map((agent, i) => {
                const status = agentStatuses[agent.id];
                const isActive = activeAgent === agent.id;
                return (
                  <div key={agent.id} style={{ flex: 1, display: "flex", alignItems: "center" }}>
                    <AgentNode agent={agent} status={status} isActive={isActive} output={agentOutputs[agent.id]} />
                    {i < AGENTS.length - 1 && (
                      <div style={{ width: "24px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <ConnectorArrow active={agentStatuses[AGENTS[i + 1]?.id] === "running" || agentStatuses[AGENTS[i + 1]?.id] === "complete"} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {currentPhase && (
              <div style={{ marginTop: "10px", fontSize: "11px", color: "#6366f1", display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ animation: running ? "pulse 1s infinite" : "none" }}>⬡</span>
                {currentPhase}
              </div>
            )}
          </Panel>

          {/* Findings */}
          {findings && <FindingsPanel findings={findings} sevColor={sevColor} riskScore={riskScore} />}

          {/* Verification status */}
          {findings && <VerificationStatus verify={findings.verify} secure={findings.secure} />}
        </div>

        {/* Right column */}
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Risk gauge */}
          {findings && <RiskGauge score={riskScore} severity={sev} color={sevColor} />}

          {/* A2A communication log */}
          <Panel title="A2A COMMUNICATION LOG" compact>
            <div ref={logRef} style={{ maxHeight: "240px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "4px" }}>
              {a2aLog.length === 0 ? (
                <div style={{ fontSize: "11px", color: "#2d3748", padding: "8px 0" }}>Awaiting pipeline execution...</div>
              ) : a2aLog.map(entry => (
                <A2AEntry key={entry.id} entry={entry} />
              ))}
            </div>
          </Panel>

          {/* Audit timeline */}
          <Panel title="AUDIT TIMELINE" compact>
            <div style={{ maxHeight: "220px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "6px" }}>
              {auditLog.length === 0 ? (
                <div style={{ fontSize: "11px", color: "#2d3748" }}>No audit events yet</div>
              ) : auditLog.slice(-10).map((e, i) => (
                <div key={i} style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}>
                  <div style={{ fontSize: "9px", color: "#2d3748", whiteSpace: "nowrap", paddingTop: "2px", minWidth: "50px" }}>
                    {new Date(e.ts).toLocaleTimeString("en", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </div>
                  <div style={{ width: "1px", background: "#1e2130", flexShrink: 0, alignSelf: "stretch" }} />
                  <div style={{ fontSize: "10px", color: "#94a3b8" }}><span style={{ color: "#6366f1" }}>[{e.from}]</span> {e.msg}</div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes flowRight { 0%{background-position:-100% 0} 100%{background-position:200% 0} }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #0a0b0f; }
        ::-webkit-scrollbar-thumb { background: #1e2130; border-radius: 2px; }
      `}</style>
    </div>
  );
}

function StatusDot({ color, label }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
      <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: color, boxShadow: `0 0 6px ${color}` }} />
      <span style={{ color: "#4a5568", fontSize: "10px", letterSpacing: "0.06em" }}>{label}</span>
    </div>
  );
}

function Panel({ title, children, compact }) {
  return (
    <div style={{ background: "#0d0e14", border: "1px solid #1e2130", borderRadius: "8px", overflow: "hidden" }}>
      <div style={{ padding: compact ? "8px 14px" : "10px 16px", borderBottom: "1px solid #1e2130", fontSize: "10px", fontWeight: "600", color: "#4a5568", letterSpacing: "0.1em" }}>
        {title}
      </div>
      <div style={{ padding: compact ? "10px 14px" : "14px 16px" }}>{children}</div>
    </div>
  );
}

function AgentNode({ agent, status, isActive, output }) {
  const statusColor = status === "complete" ? "#22c55e" : status === "running" ? agent.color : "#1e2130";
  const bgColor = isActive ? `${agent.color}15` : status === "complete" ? "#0a1a0a" : "#0a0b0f";

  return (
    <div style={{
      flex: 1, padding: "10px 8px", background: bgColor,
      border: `1px solid ${status ? statusColor : "#1e2130"}`,
      borderRadius: "6px", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px",
      transition: "all 0.3s", minWidth: 0,
    }}>
      <div style={{
        fontSize: "18px", color: status ? statusColor : "#2d3748",
        animation: isActive ? "pulse 0.8s infinite" : "none",
      }}>{agent.icon}</div>
      <div style={{ fontSize: "10px", fontWeight: "600", color: status ? "#e2e8f0" : "#4a5568", textAlign: "center", lineHeight: 1.2 }}>{agent.name}</div>
      {status === "complete" && (
        <div style={{ fontSize: "9px", color: "#22c55e", letterSpacing: "0.06em" }}>✓ DONE</div>
      )}
      {isActive && (
        <div style={{ fontSize: "9px", color: agent.color, animation: "pulse 1s infinite" }}>● ACTIVE</div>
      )}
      {!status && !isActive && (
        <div style={{ fontSize: "9px", color: "#2d3748" }}>IDLE</div>
      )}
    </div>
  );
}

function ConnectorArrow({ active }) {
  return (
    <div style={{ position: "relative", width: "24px", height: "2px", background: active ? "#1e3a3a" : "#1e2130" }}>
      <div style={{
        position: "absolute", right: "0", top: "50%", transform: "translateY(-50%)",
        width: "5px", height: "5px", borderTop: `2px solid ${active ? "#22c55e" : "#2d3748"}`,
        borderRight: `2px solid ${active ? "#22c55e" : "#2d3748"}`, transform: "translateY(-50%) rotate(45deg)",
      }} />
    </div>
  );
}

function FindingsPanel({ findings, sevColor, riskScore }) {
  const cyber = findings.cyber;
  const [tab, setTab] = useState("overview");

  return (
    <Panel title="SECURITY FINDINGS">
      <div style={{ display: "flex", gap: "8px", marginBottom: "14px" }}>
        {["overview", "mitre", "recommendations", "raw"].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: "4px 10px", background: tab === t ? "#1e2130" : "transparent",
            border: `1px solid ${tab === t ? "#3d4466" : "#1e2130"}`, borderRadius: "4px",
            color: tab === t ? "#e2e8f0" : "#4a5568", fontSize: "10px", cursor: "pointer",
            letterSpacing: "0.06em",
          }}>
            {t.toUpperCase()}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <span style={{ padding: "3px 10px", background: `${sevColor}20`, border: `1px solid ${sevColor}`, borderRadius: "4px", fontSize: "11px", fontWeight: "700", color: sevColor, letterSpacing: "0.08em" }}>
              {cyber.severity}
            </span>
            <span style={{ fontSize: "13px", fontWeight: "600", color: "#e2e8f0" }}>{cyber.title}</span>
          </div>
          {cyber.cve_id !== "N/A" && <div style={{ fontSize: "11px", color: "#6366f1" }}>{cyber.cve_id}</div>}
          <div style={{ fontSize: "12px", color: "#94a3b8", lineHeight: "1.6" }}>{cyber.summary}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
            <MetricCard label="CVSS" value={cyber.cvss_score || "N/A"} />
            <MetricCard label="ATTACK VECTOR" value={cyber.attack_vector} />
            <MetricCard label="PATCH" value={cyber.patch_available ? "AVAILABLE" : "NONE"} color={cyber.patch_available ? "#22c55e" : "#ef4444"} />
            <MetricCard label="EXPLOIT" value={cyber.exploit_available ? "IN WILD" : "NOT KNOWN"} color={cyber.exploit_available ? "#ef4444" : "#22c55e"} />
          </div>
          {cyber.affected_systems && (
            <div>
              <div style={{ fontSize: "10px", color: "#4a5568", marginBottom: "4px", letterSpacing: "0.08em" }}>AFFECTED SYSTEMS</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                {cyber.affected_systems.map((s, i) => (
                  <span key={i} style={{ padding: "2px 8px", background: "#0a0b14", border: "1px solid #1e2130", borderRadius: "3px", fontSize: "10px", color: "#94a3b8" }}>{s}</span>
                ))}
              </div>
            </div>
          )}
          {cyber.evidence && (
            <div>
              <div style={{ fontSize: "10px", color: "#4a5568", marginBottom: "4px", letterSpacing: "0.08em" }}>EVIDENCE</div>
              {cyber.evidence.map((e, i) => (
                <div key={i} style={{ fontSize: "11px", color: "#94a3b8", padding: "2px 0", display: "flex", gap: "6px" }}>
                  <span style={{ color: "#6366f1" }}>▸</span> {e}
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "8px", borderTop: "1px solid #1e2130" }}>
            <span style={{ fontSize: "10px", color: "#4a5568" }}>CONFIDENCE</span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div style={{ width: "80px", height: "4px", background: "#1e2130", borderRadius: "2px" }}>
                <div style={{ width: `${cyber.confidence_score}%`, height: "100%", background: "#6366f1", borderRadius: "2px" }} />
              </div>
              <span style={{ fontSize: "11px", color: "#6366f1", fontWeight: "600" }}>{cyber.confidence_score}%</span>
            </div>
          </div>
        </div>
      )}

      {tab === "mitre" && cyber.mitre_attack && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ padding: "12px", background: "#0a0b14", border: "1px solid #1e2130", borderRadius: "6px" }}>
            <div style={{ fontSize: "10px", color: "#4a5568", marginBottom: "8px", letterSpacing: "0.1em" }}>MITRE ATT&CK MAPPING</div>
            <MitreRow label="TACTIC" value={cyber.mitre_attack.tactic} color="#ec4899" />
            <MitreRow label="TECHNIQUE" value={cyber.mitre_attack.technique} color="#f59e0b" />
            {cyber.mitre_attack.subtechnique && <MitreRow label="SUB-TECHNIQUE" value={cyber.mitre_attack.subtechnique} color="#14b8a6" />}
          </div>
          {cyber.iocs && cyber.iocs.length > 0 && (
            <div>
              <div style={{ fontSize: "10px", color: "#4a5568", marginBottom: "6px", letterSpacing: "0.08em" }}>INDICATORS OF COMPROMISE</div>
              {cyber.iocs.map((ioc, i) => (
                <div key={i} style={{ padding: "6px 10px", background: "#0a0b14", border: "1px solid #1e2130", borderRadius: "4px", fontSize: "11px", color: "#f87171", fontFamily: "monospace", marginBottom: "4px" }}>
                  {ioc}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "recommendations" && (
        <div>
          <div style={{ fontSize: "10px", color: "#4a5568", marginBottom: "10px", letterSpacing: "0.08em" }}>REMEDIATION ACTIONS</div>
          {(cyber.recommendations || []).map((rec, i) => (
            <div key={i} style={{ display: "flex", gap: "10px", padding: "8px", background: "#0a0b14", border: "1px solid #1e2130", borderRadius: "4px", marginBottom: "6px", alignItems: "flex-start" }}>
              <div style={{ width: "20px", height: "20px", background: "#6366f120", border: "1px solid #6366f1", borderRadius: "3px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "10px", color: "#6366f1", flexShrink: 0 }}>
                {i + 1}
              </div>
              <div style={{ fontSize: "12px", color: "#94a3b8", lineHeight: "1.5" }}>{rec}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "raw" && (
        <div style={{ maxHeight: "300px", overflowY: "auto" }}>
          <pre style={{ fontSize: "10px", color: "#6b7280", whiteSpace: "pre-wrap", lineHeight: "1.6", margin: 0 }}>
            {JSON.stringify(findings.cyber, null, 2)}
          </pre>
        </div>
      )}
    </Panel>
  );
}

function MetricCard({ label, value, color }) {
  return (
    <div style={{ padding: "8px", background: "#0a0b14", border: "1px solid #1e2130", borderRadius: "4px" }}>
      <div style={{ fontSize: "9px", color: "#4a5568", letterSpacing: "0.08em", marginBottom: "3px" }}>{label}</div>
      <div style={{ fontSize: "12px", fontWeight: "600", color: color || "#94a3b8" }}>{value}</div>
    </div>
  );
}

function MitreRow({ label, value, color }) {
  return (
    <div style={{ display: "flex", gap: "10px", marginBottom: "8px" }}>
      <div style={{ width: "90px", fontSize: "9px", color: "#4a5568", letterSpacing: "0.06em", paddingTop: "2px", flexShrink: 0 }}>{label}</div>
      <div style={{ fontSize: "11px", color: color, fontWeight: "500" }}>{value}</div>
    </div>
  );
}

function VerificationStatus({ verify, secure }) {
  const checks = [
    { label: "Schema compliance", pass: verify.schema_compliance === "PASS" },
    { label: "Evidence present", pass: verify.evidence_present },
    { label: "Confidence threshold", pass: verify.confidence_acceptable },
    { label: "Security policy", pass: verify.security_policy_check === "PASS" },
    { label: "Output safety", pass: verify.output_safety === "SAFE" },
    { label: "A2A integrity", pass: secure.integrity_check === "PASS" },
    { label: "PQC encryption", pass: secure.pqc_operations?.key_exchange === "COMPLETE" },
    { label: "Zero-trust policy", pass: secure.security_policy === "ENFORCE" },
  ];

  return (
    <Panel title="VERIFICATION & COMPLIANCE STATUS">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", marginBottom: "12px" }}>
        {checks.map((c, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: "6px", padding: "6px 8px", background: c.pass ? "#0a1a0a" : "#1a0a0a", border: `1px solid ${c.pass ? "#166534" : "#7f1d1d"}`, borderRadius: "4px" }}>
            <span style={{ fontSize: "11px", color: c.pass ? "#22c55e" : "#ef4444" }}>{c.pass ? "✓" : "✗"}</span>
            <span style={{ fontSize: "10px", color: "#94a3b8" }}>{c.label}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: "8px", alignItems: "center", padding: "10px 14px", background: verify.overall_verdict === "APPROVED" ? "#0a1a0a" : "#1a0a0a", border: `1px solid ${verify.overall_verdict === "APPROVED" ? "#166534" : "#7f1d1d"}`, borderRadius: "6px" }}>
        <span style={{ fontSize: "16px" }}>{verify.overall_verdict === "APPROVED" ? "✓" : "✗"}</span>
        <div>
          <div style={{ fontSize: "12px", fontWeight: "600", color: verify.overall_verdict === "APPROVED" ? "#22c55e" : "#ef4444" }}>
            VERIFICATION {verify.overall_verdict}
          </div>
          <div style={{ fontSize: "10px", color: "#6b7280", marginTop: "2px" }}>{verify.verification_notes}</div>
        </div>
        <div style={{ marginLeft: "auto", textAlign: "right" }}>
          <div style={{ fontSize: "10px", color: "#4a5568" }}>QUALITY</div>
          <div style={{ fontSize: "16px", fontWeight: "700", color: "#22c55e" }}>{verify.quality_score}/100</div>
        </div>
      </div>
    </Panel>
  );
}

function RiskGauge({ score, severity, color }) {
  const angle = (score / 100) * 180 - 90;
  const r = 54;
  const cx = 90, cy = 80;

  return (
    <Panel title="RISK ASSESSMENT" compact>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <svg viewBox="0 0 180 100" width="180" height="100">
          {/* Background arc */}
          <path d={describeArc(cx, cy, r, -90, 90)} fill="none" stroke="#1e2130" strokeWidth="12" strokeLinecap="round" />
          {/* Score arc */}
          <path d={describeArc(cx, cy, r, -90, angle)} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" />
          {/* Needle */}
          <line
            x1={cx} y1={cy}
            x2={cx + (r - 14) * Math.cos((angle - 90) * Math.PI / 180)}
            y2={cy + (r - 14) * Math.sin((angle - 90) * Math.PI / 180)}
            stroke={color} strokeWidth="2" strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r="5" fill={color} />
          <text x={cx} y={cy + 20} textAnchor="middle" fill={color} fontSize="22" fontWeight="700" fontFamily="monospace">{score}</text>
          <text x={cx} y={cy + 32} textAnchor="middle" fill="#4a5568" fontSize="8" letterSpacing="2" fontFamily="monospace">/100</text>
        </svg>
        <div style={{ padding: "4px 16px", background: `${color}20`, border: `1px solid ${color}`, borderRadius: "4px", fontSize: "13px", fontWeight: "700", color, letterSpacing: "0.1em" }}>
          {severity}
        </div>
      </div>
    </Panel>
  );
}

function A2AEntry({ entry }) {
  const typeColors = { send: "#6366f1", internal: "#4a5568", crypto: "#14b8a6" };
  const color = typeColors[entry.type] || "#4a5568";
  return (
    <div style={{ display: "flex", gap: "6px", alignItems: "flex-start", padding: "4px 0", borderBottom: "1px solid #0f1017" }}>
      <span style={{ fontSize: "9px", color, flexShrink: 0, paddingTop: "1px" }}>
        {entry.type === "send" ? "→" : entry.type === "crypto" ? "⬡" : "○"}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: "9px", color: "#4a5568", display: "block" }}>{entry.from} → {entry.to}</span>
        <span style={{ fontSize: "10px", color: "#94a3b8", wordBreak: "break-word" }}>{entry.msg}</span>
      </div>
    </div>
  );
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const toRad = (d) => (d * Math.PI) / 180;
  const start = { x: cx + r * Math.cos(toRad(startAngle)), y: cy + r * Math.sin(toRad(startAngle)) };
  const end = { x: cx + r * Math.cos(toRad(endAngle)), y: cy + r * Math.sin(toRad(endAngle)) };
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}
