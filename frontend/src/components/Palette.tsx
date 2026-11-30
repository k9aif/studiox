import { useEffect, useRef, useState } from 'react';
import type { PaletteComponent, ComponentType, NodeData } from '../types';
import { useStore } from '../store';
import { VALID_TARGETS, VALID_NEXT_LABEL } from '../rules';
import { PROJECT_TEMPLATES } from '../templates';
import type { ProjectTemplate } from '../templates';
import { openImportedRecord, SHARED_CHANGED_EVENT } from '../importedProject';
import { AGENT_FRAMEWORKS, frameworkOf, withFramework } from '../agentFrameworks';

const COMPONENT_COLORS: Record<string, string> = {
  intent_squad: '#06b6d4',
  router: '#6366f1', orchestrator: '#8b5cf6', hil_orchestrator: '#14b8a6', hil_gate: '#14b8a6', squad: '#0ea5e9',
  agent: '#10b981', validation_loop: '#f59e0b', critic_actor: '#ef4444', guard: 'var(--n-64748b)',
  // Adapters — muted tones to signal "deterministic / non-agentic"
  messaging_adapter: '#8a5a1a',
  workflow_adapter: '#92764a', process_adapter: '#3d7a8a', api_adapter: '#3d5a8a',
  bpm_adapter: '#7a3d8a', rules_adapter: '#3d8a5a', data_adapter: '#8a4a3d',
};
const AGENT_TYPE_MAP: Record<string, string> = {
  BaseAgent: 'agent', K9ValidationLoopAgent: 'validation_loop', K9CriticActorAgent: 'critic_actor',
};
const ABB_MAP: Record<string, string> = {
  BaseAgent: 'BaseAgent', K9ValidationLoopAgent: 'K9ValidationLoopAgent', K9CriticActorAgent: 'K9CriticActorAgent',
};
const ICONS: Record<string, string> = {
  intent_squad: '⊕',
  router: '⇄', orchestrator: '◈', hil_orchestrator: '◇', hil_gate: '◆', squad: '◫', agent: '◉',
  validation_loop: '↻', critic_actor: '⇌', guard: '⊛',
  // Adapters
  messaging_adapter: '⊜',
  workflow_adapter: '⇒', process_adapter: '⊳', api_adapter: '⊙',
  bpm_adapter: '⬡', rules_adapter: '⊟', data_adapter: '⊞',
};

const ADAPTERS = [
  { type: 'messaging_adapter', label: 'Messaging Adapter',   abbClass: 'MessagingAdapter',   color: '#8a5a1a', description: 'Event bus (Kafka, RabbitMQ, SQS/SNS) — can trigger Workflow or Process Flow adapters' },
  { type: 'workflow_adapter',  label: 'Workflow Adapter',    abbClass: 'WorkflowAdapter',    color: '#92764a', description: 'Delegates to a workflow engine (Airflow, Step Functions, IBM BAW)' },
  { type: 'process_adapter',   label: 'Process Flow Adapter', abbClass: 'ProcessFlowAdapter', color: '#3d7a8a', description: 'Integration platform (MuleSoft, TIBCO, IBM App Connect)' },
  { type: 'api_adapter',       label: 'API Adapter',          abbClass: 'ApiAdapter',         color: '#3d5a8a', description: 'Calls an external REST or GraphQL API endpoint' },
  { type: 'bpm_adapter',       label: 'BPM Adapter',          abbClass: 'BpmAdapter',         color: '#7a3d8a', description: 'BPM engine (Appian, Pega, Camunda, IBM BAW)' },
  { type: 'rules_adapter',     label: 'Rules Adapter',        abbClass: 'RulesAdapter',       color: '#3d8a5a', description: 'Business rules engine (Drools, IBM ODM, Corticon)' },
  { type: 'data_adapter',      label: 'Data Adapter',         abbClass: 'DataAdapter',        color: '#8a4a3d', description: 'Direct database or data warehouse read/write' },
];

let _pid = 200;
const uid2 = () => `regen-${_pid++}`;

interface PaletteProps {
  onDragStart: (e: React.DragEvent, component: PaletteComponent) => void;
  onSwitchToCanvas?: () => void;
}

type PaletteTab = 'components' | 'project';


function slugify(s: string) {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

// K9-AIF applications imported from GitHub by any visitor (shared on the
// Studio server): click to open one on the canvas, read only.
function SharedApplications() {
  const project = useStore((s) => s.project);
  const addLog = useStore((s) => s.addLog);
  const [items, setItems] = useState<any[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const load = () => fetch('/api/k9aif-project/shared')
      .then((r) => (r.ok ? r.json() : { projects: [] }))
      .then((d) => setItems(d.projects ?? []))
      .catch(() => setItems([]));
    load();
    window.addEventListener(SHARED_CHANGED_EVENT, load);
    return () => window.removeEventListener(SHARED_CHANGED_EVENT, load);
  }, []);

  // Same guard as the template picker: never replace work in progress.
  const locked = Boolean(project.project_name?.trim()) && !project.imported_from;

  const open = async (id: string) => {
    if (locked || busy) return;
    setBusy(id);
    try {
      const res = await fetch(`/api/k9aif-project/shared/${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail ?? `Server error ${res.status}`);
      openImportedRecord(data);
    } catch (err: any) {
      addLog(`Could not open ${id}: ${err.message ?? 'unknown'}`, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="palette-templates" style={{ paddingTop: 12 }}>
      <div className="palette-project-label">K9-AIF applications</div>
      {items.length === 0 && (
        <div style={{ fontSize: 11, color: 'var(--n-8892a4)', lineHeight: 1.5 }}>
          None yet. Import one from Intake → Import K9-AIF Project.
        </div>
      )}
      {locked && items.length > 0 && (
        <div style={{ fontSize: 11, color: 'var(--n-8892a4)', marginBottom: 6, lineHeight: 1.5 }}>
          A project is loaded. Click <strong>Clear</strong> first to open one.
        </div>
      )}
      {items.map((it) => {
        const active = project.imported_from?.repo === it.repo;
        return (
          <div
            key={it.id}
            onClick={() => open(it.id)}
            title={locked ? 'Clear the current project first' : `Open ${it.name} on the canvas`}
            style={{
              padding: '6px 8px', marginBottom: 4, borderRadius: 5, fontSize: 12, lineHeight: 1.45,
              cursor: locked ? 'not-allowed' : 'pointer', opacity: locked ? 0.5 : 1,
              border: `1px solid ${active ? '#14b8a6' : 'rgba(148,163,184,0.25)'}`,
            }}
          >
            <div style={{ fontWeight: 600, color: '#14b8a6' }}>{busy === it.id ? '⟳ ' : ''}{it.name}</div>
            <div style={{ color: 'var(--n-8892a4)', fontSize: 11 }}>
              {it.repo}{it.commit_short ? ` @ ${it.commit_short}` : ''}
            </div>
            {it.counts && (
              <div style={{ color: 'var(--n-8892a4)', fontSize: 11 }}>
                {it.counts.orchestrators} orch · {it.counts.squads} squads · {it.counts.agents} agents · {it.counts.gates} gates
              </div>
            )}
            {it.live_url && (
              <a href={it.live_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
                 style={{ fontSize: 11, color: '#93c5fd' }}>
                Live: {String(it.live_url).replace(/^https:\/\//, '')}
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Palette({ onDragStart, onSwitchToCanvas }: PaletteProps) {
  const [tab, setTab] = useState<PaletteTab>('project');
  const [components, setComponents] = useState<PaletteComponent[]>([]);
  const [projectsRoot, setProjectsRoot] = useState('');
  const [lastTemplate, setLastTemplate] = useState<ProjectTemplate | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const toggleSection = (id: string) => setExpandedSections((s) => ({ ...s, [id]: !s[id] }));
  const isFirstRender = useRef(true);
  const { project, setProject, resetCanvasNodesForRebuild, addNode, onConnect,
          nodes, selectedNodeId, setGenerating, layoutCanvas, collapseAllSquads,
          addLog, setLastTemplateSuggestion, setLastTemplateId,
          reapplyTemplate, pendingCanvasSuggestion, setPendingCanvasSuggestion,
          setLastSpecFile, setSpecImported, canvasIsRuleBased,
          setLastBpmnFile, setCanvasIsRuleBased } = useStore();


  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then((cfg) => {
        if (cfg.projects_root) setProjectsRoot(cfg.projects_root);
      })
      .catch(() => {});
  }, []);


  // When container root loads, fix project_folder if it's wrong or empty
  useEffect(() => {
    if (!projectsRoot) return;
    const root = projectsRoot.endsWith('/') ? projectsRoot : `${projectsRoot}/`;
    const currentFolder = project.project_folder;
    if (!currentFolder || !currentFolder.startsWith(root)) {
      setProject({ ...project, project_folder: containerOutputPath(project.project_name) });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectsRoot]);

  const containerOutputPath = (name: string) => {
    const root = projectsRoot.endsWith('/') ? projectsRoot : `${projectsRoot}/`;
    const slug = slugify(name);
    return slug ? `${root}k9_projects/${slug}/` : `${root}k9_projects/`;
  };

  const setField = (key: string, val: string) => {
    const updated = { ...project, [key]: val };
    if (key === 'project_name') updated.project_folder = containerOutputPath(val);
    setProject(updated);
  };
  void setField; // used by BPMN import path via setProject indirectly

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const selectedType = selectedNode ? (selectedNode.data as NodeData).componentType : null;
  const validNextTypes: ComponentType[] | null = selectedType ? VALID_TARGETS[selectedType] : null;

  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return; }
    if (lastTemplate?.suggestion) {
      buildCanvas(lastTemplate.suggestion);
      addLog(`↺ Reset to template: ${lastTemplate.name}`);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reapplyTemplate]);

  useEffect(() => {
    if (!pendingCanvasSuggestion) return;
    buildCanvas(pendingCanvasSuggestion);
    setPendingCanvasSuggestion(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCanvasSuggestion]);

  useEffect(() => {
    fetch('/api/components')
      .then((r) => r.json())
      .then((d) => setComponents(d.components))
      .catch(() => setComponents([
        { type: 'intent_squad',    label: 'Intent Orchestrator', abbClass: 'IntentOrchestrator', color: '#06b6d4', description: 'Kafka consumer on intent.in — classifies unknown events and re-routes to domain topic', singleton: true },
        { type: 'router',          label: 'Router',          abbClass: 'K9EventRouter',        color: '#6366f1', description: 'Routes events to orchestrators', singleton: true },
        { type: 'orchestrator',    label: 'Orchestrator',    abbClass: 'BaseOrchestrator',      color: '#8b5cf6', description: 'Coordinates squad execution' },
        { type: 'squad',           label: 'Squad',           abbClass: 'BaseSquad',             color: '#0ea5e9', description: 'Executes agent flow in sequence' },
        { type: 'agent',           label: 'Agent',           abbClass: 'BaseAgent',             color: '#10b981', description: 'One-shot BaseAgent' },
        { type: 'validation_loop', label: 'Validation Loop', abbClass: 'K9ValidationLoopAgent', color: '#f59e0b', description: 'Iterative reasoning loop' },
        { type: 'critic_actor',    label: 'Critic-Actor',    abbClass: 'K9CriticActorAgent',    color: '#ef4444', description: 'Generate-critique-refine' },
        { type: 'guard',           label: 'Guard',           abbClass: 'BaseGovernance',        color: 'var(--n-64748b)', description: 'Governance / zero-trust' },
        { type: 'hil_orchestrator', label: 'HIL Orchestrator', abbClass: 'BaseHILOrchestrator', color: '#14b8a6', description: 'Event-driven HIL orchestrator', singleton: true },
      ]));
  }, []);

  const buildCanvas = (suggestion: any) => {
    resetCanvasNodesForRebuild();
    const cx = 480;
    const routerId = uid2();
    // An imported K9-AIF project names its own router (e.g. DasRouter)
    addNode({ id: routerId, type: 'k9node', position: { x: cx - 90, y: 60 },
      data: { label: suggestion.router ?? 'K9EventRouter', componentType: 'router' as ComponentType, color: COMPONENT_COLORS.router, abbClass: 'K9EventRouter', description: 'Routes events by event_type' } });

    const kafkaId = 'system-kafka';
    addNode({ id: kafkaId, type: 'k9node', position: { x: cx + 160, y: 60 },
      data: { label: 'Message Bus', componentType: 'system' as ComponentType, color: 'var(--n-334155)', abbClass: 'Apache Kafka', description: 'Event streaming backbone', system: true } });
    onConnect({ source: routerId, target: kafkaId, sourceHandle: 's-right', targetHandle: 't-left' });

    // Track orchestrator name → node ID so adapters can wire to the right parent
    const orchNameToId: Record<string, string> = {};

    // Resolve each orchestrator's squads by relationship, never by array
    // position — BPMN import (and any source with a mix of GREEN adapter-only
    // lanes and AI lanes) does not guarantee orchestrators[i] pairs with
    // squads[i]; a positional guess silently wires an orchestrator to a
    // different lane's squad the moment any earlier orchestrator has none.
    const squadByName: Record<string, any> = {};
    (suggestion.squads ?? []).forEach((sq: any) => { squadByName[sq.name] = sq; });
    const claimedSquadNames = new Set<string>();
    // A squad several orchestrators run (an imported project's shared
    // GateReadiness/PackageAssembly squads) is one node with an edge from
    // each, not a copy per orchestrator.
    const squadNodeByName: Record<string, string> = {};

    suggestion.orchestrators?.forEach((o: any, oi: number) => {
      const orchId = uid2();
      orchNameToId[o.name] = orchId;
      const orchX = cx - 90 + oi * 300;
      addNode({ id: orchId, type: 'k9node', position: { x: orchX, y: 220 },
        data: { label: o.name, componentType: 'orchestrator' as ComponentType, color: COMPONENT_COLORS.orchestrator, abbClass: 'BaseOrchestrator', description: `Orchestrator for ${o.name}` } });
      onConnect({ source: routerId, target: orchId, sourceHandle: 's-right', targetHandle: 't-left' });
      onConnect({ source: kafkaId, target: orchId, sourceHandle: 's-right', targetHandle: 't-left' });

      let orchSquads: any[];
      if (Array.isArray(o.squads)) {
        // Explicit linkage from the backend (e.g. bpmn_service.py) — authoritative,
        // including the deliberately-empty case (GREEN/adapter-only orchestrator).
        orchSquads = o.squads.map((name: string) => squadByName[name]).filter(Boolean);
      } else {
        // No explicit linkage (older suggestion shapes, e.g. spec-doc import) —
        // match by shared name stem (Orchestrator/Squad suffix stripped) instead
        // of guessing by position.
        const stem = String(o.name).replace(/Orchestrator$/, '');
        orchSquads = (suggestion.squads ?? []).filter((sq: any) =>
          !claimedSquadNames.has(sq.name) && String(sq.name).replace(/Squad$/, '').startsWith(stem)
        );
      }
      orchSquads.forEach((sq: any) => claimedSquadNames.add(sq.name));
      orchSquads.forEach((sq: any) => {
        if (squadNodeByName[sq.name]) {
          onConnect({ source: orchId, target: squadNodeByName[sq.name], sourceHandle: 's-right', targetHandle: 't-left' });
          return;
        }
        const squadId = uid2();
        squadNodeByName[sq.name] = squadId;
        addNode({ id: squadId, type: 'k9node', position: { x: orchX - 20, y: 400 },
          data: { label: sq.name, componentType: 'squad' as ComponentType, color: COMPONENT_COLORS.squad, abbClass: 'BaseSquad', description: sq.description || `Squad: ${sq.name}`, zone: sq.zone } });
        onConnect({ source: orchId, target: squadId, sourceHandle: 's-right', targetHandle: 't-left' });

        const count = (sq.agents ?? []).length;
        const spacing = Math.min(210, 800 / Math.max(count, 1));
        const startX = (orchX - 20) - ((count - 1) * spacing) / 2;
        sq.agents?.forEach((name: string, ai: number) => {
          const def = suggestion.agents?.find((a: any) => a.name === name);
          const atype = def?.type ?? 'BaseAgent';
          const ntype = AGENT_TYPE_MAP[atype] ?? 'agent';
          const agId = uid2();
          addNode({ id: agId, type: 'k9node', position: { x: startX + ai * spacing, y: 580 },
            data: { label: name, componentType: ntype as ComponentType, color: COMPONENT_COLORS[ntype], abbClass: ABB_MAP[atype] ?? 'BaseAgent',
              agentType: atype, zone: def?.zone, processId: def?.process_id, model: def?.model ?? 'general', pattern: 'reasoning', description: def?.description ?? '' } });
          onConnect({ source: squadId, target: agId, sourceHandle: 's-right', targetHandle: 't-left' });
        });
      });
    });

    // HIL gates of an imported project (its process model): the orchestrator
    // that prepares the package → gate, and gate → the orchestrator its
    // approval starts. Teal, like the HIL Orchestrator.
    (suggestion.gates ?? []).forEach((g: any, gi: number) => {
      const gateId = uid2();
      const parts = [
        g.authority ? `Decides: ${g.authority}` : '',
        g.parallel ? 'Parallel, never blocks the flow' : (g.blocking ? 'Blocking' : 'Non-blocking'),
        g.criteria_count ? `${g.criteria_count} entry criteria` : '',
        g.hil_location ? `K9X HIL: ${g.hil_location}` : '',
        g.starts_run ? `Approval starts the ${g.starts_run} run` : 'Records the decision; starts no run',
      ].filter(Boolean);
      addNode({ id: gateId, type: 'k9node', position: { x: cx + 400, y: 220 + gi * 100 },
        data: { label: g.title || g.id, componentType: 'hil_gate' as ComponentType, color: COMPONENT_COLORS.hil_gate,
          abbClass: 'K9X HIL gate', description: parts.join(' · ') } });
      const prep = g.orchestrator ? orchNameToId[g.orchestrator] : undefined;
      if (prep) onConnect({ source: prep, target: gateId, sourceHandle: 's-right', targetHandle: 't-left' });
      const next = g.starts_orchestrator ? orchNameToId[g.starts_orchestrator] : undefined;
      if (next) onConnect({ source: gateId, target: next, sourceHandle: 's-right', targetHandle: 't-left' });
    });

    // Place integration adapters — wired from their orchestrator (or Router if none)
    const adapterList: any[] = suggestion.adapters ?? [];
    adapterList.forEach((a: any, idx: number) => {
      const adapterType = (a.adapter_type ?? 'api_adapter') as ComponentType;
      const abbClass = (a.adapter_type ?? 'api_adapter')
        .split('_').map((w: string) => w[0].toUpperCase() + w.slice(1)).join('');
      const sourceId = a.orchestrator ? (orchNameToId[a.orchestrator] ?? routerId) : routerId;
      const orchIdx = Object.keys(orchNameToId).indexOf(a.orchestrator ?? '');
      const baseX = cx - 90 + Math.max(orchIdx, 0) * 300;
      const adapterId = uid2();
      addNode({ id: adapterId, type: 'k9node',
        position: { x: baseX + 160 + (idx % 3) * 180, y: 400 + Math.floor(idx / 3) * 120 },
        data: { label: a.name, componentType: adapterType, color: COMPONENT_COLORS[adapterType] ?? '#3d5a8a',
          abbClass, description: a.description ?? a.name, zone: a.zone, processId: a.process_id } });
      onConnect({ source: sourceId, target: adapterId, sourceHandle: 's-right', targetHandle: 't-left' });
    });

    // Ravi: "I see in the traceability that there is HITL touchpoint. but,
    // on the canvas, however, I do not see the HIL orchestration... system
    // should add it since process studio output and traceability had it."
    // bpmn_service.py's build_mapping_document() marks any AMBER zone task
    // "Human review before the workflow proceeds" and any RED zone task
    // "Dual approval required" (_HITL_BY_ZONE) — the same zone value is
    // already carried on each suggestion.agents entry here (see `zone:
    // def?.zone` above), so no separate lookup is needed. One shared HIL
    // Orchestrator + HILSquad + HILAgent for the whole canvas (not one per
    // touchpoint) — same shape as Canvas.tsx's manual drag-and-drop wiring,
    // teal `#14b8a6`, off the Kafka bus rather than under any one
    // BaseOrchestrator, matching how a real event-driven HIL checkpoint
    // resumes the workflow after a human decision.
    const needsHil = (suggestion.agents ?? []).some((a: any) =>
      ['AMBER', 'RED'].includes(String(a.zone ?? '').toUpperCase())
    );
    if (needsHil) {
      const HIL_COLOR = COMPONENT_COLORS.hil_orchestrator;
      const hilX = cx - 90 + (suggestion.orchestrators?.length ?? 0) * 300;
      const hilId = uid2();
      addNode({ id: hilId, type: 'k9node', position: { x: hilX, y: 220 },
        data: { label: 'HILOrch', componentType: 'hil_orchestrator' as ComponentType, color: HIL_COLOR, abbClass: 'BaseHILOrchestrator', description: 'Event-driven HIL orchestrator — resumes the workflow after a human decision' } });
      onConnect({ source: kafkaId, target: hilId, sourceHandle: 's-right', targetHandle: 't-left' });

      const hilSquadId = uid2();
      addNode({ id: hilSquadId, type: 'k9node', position: { x: hilX + 240, y: 220 },
        data: { label: 'HILSquad', componentType: 'squad' as ComponentType, color: HIL_COLOR, abbClass: 'BaseSquad', description: 'Squad for post-human-action processing' } });
      onConnect({ source: hilId, target: hilSquadId, sourceHandle: 's-right', targetHandle: 't-left' });

      const hilAgentId = uid2();
      addNode({ id: hilAgentId, type: 'k9node', position: { x: hilX + 480, y: 220 },
        data: { label: 'HILAgent', componentType: 'agent' as ComponentType, color: HIL_COLOR, abbClass: 'BaseAgent', agentType: 'BaseAgent', model: 'general', pattern: 'reasoning', description: 'Processes the human decision and continues the workflow' } });
      onConnect({ source: hilSquadId, target: hilAgentId, sourceHandle: 's-right', targetHandle: 't-left' });
    }

    // Auto-layout, then collapse all squads so default view is clean — except
    // right after a BPMN-confirmed build, where collapsing immediately hid
    // every agent node the user had just reviewed and confirmed in the
    // Traceability matrix. Ravi: "canvas did not show agents while the
    // scaffold did" — not data loss (scaffold generation always reads the
    // full node list regardless of collapse state), but confusing right
    // after a confirm. Other paths (templates, LLM suggestions) keep the
    // collapse-by-default behavior, where a big canvas benefits from it.
    setTimeout(() => {
      layoutCanvas();
      if (!canvasIsRuleBased) {
        setTimeout(() => collapseAllSquads(), 60);
      }
    }, 50);
  };

  return (
    <aside className="palette">

      {/* ── Tab bar ────────────────────────────────── */}
      <div className="palette-tabs" style={{ display: 'flex', alignItems: 'center' }}>
        <button
          className={`palette-tab ${tab === 'project' ? 'active' : ''}`}
          onClick={() => setTab('project')}
        >
          Project Info
        </button>
        <button
          className={`palette-tab ${tab === 'components' ? 'active' : ''}`}
          onClick={() => setTab('components')}
        >
          Components
        </button>
      </div>


      {/* ── Components tab ─────────────────────────── */}
      {tab === 'components' && (
        <>
          {selectedType && (
            <div className="palette-context-hint">
              <span className="hint-arrow">→</span> Next valid: <strong>{VALID_NEXT_LABEL[selectedType]}</strong>
            </div>
          )}
          {!selectedType && <div className="palette-hint">Drag onto canvas</div>}

          <div className="palette-list">
            {(() => {
              const singletonUsed = new Set(
                nodes
                  .filter((n) => {
                    const ct = (n.data as NodeData).componentType;
                    return components.some((c) => c.type === ct && (c as any).singleton);
                  })
                  .map((n) => (n.data as NodeData).componentType as string)
              );
              return components.map((c) => {
              const isSingletonUsed = !!(c as any).singleton && singletonUsed.has(c.type as string);
              if (isSingletonUsed) return null;
              const isValidNext = !isSingletonUsed && (validNextTypes === null || validNextTypes.includes(c.type as ComponentType));
              return (
                <div
                  key={c.type}
                  className={`palette-item ${isValidNext ? '' : 'palette-item-dimmed'} ${validNextTypes && isValidNext ? 'palette-item-highlighted' : ''}`}
                  style={{ borderLeft: `3px solid ${isValidNext ? c.color : 'var(--n-2a2a35)'}` }}
                  draggable={isValidNext}
                  onDragStart={(e) => isValidNext && onDragStart(e, c)}
                  title={isValidNext ? c.description : `Cannot connect here — ${selectedType} only connects to: ${VALID_NEXT_LABEL[selectedType ?? 'router']}`}
                >
                  <span className="palette-icon" style={{ color: isValidNext ? c.color : 'var(--n-3a3a4a)' }}>
                    {ICONS[c.type] ?? '◉'}
                  </span>
                  <div className="palette-item-text">
                    <div className="palette-label" style={{ color: isValidNext ? '' : 'var(--n-3a3a4a)' }}>{c.label}</div>
                    <div className="palette-class">{c.abbClass}</div>
                  </div>
                  {validNextTypes && isValidNext && (
                    <span className="palette-valid-badge" style={{ color: c.color }}>✓</span>
                  )}
                  {validNextTypes && !isValidNext && (
                    <span className="palette-invalid-badge">✗</span>
                  )}
                </div>
              );
            });
            })()}
          </div>

          {/* ── Integration Adapters ───────────────────── */}
          <div style={{ margin: '10px 0 0', borderTop: '1px solid var(--n-1e2535)' }} />
          <div className="palette-section-title" style={{ marginTop: 10, color: 'var(--n-94a3b8)' }}>
            Integration Adapters
            <span style={{ fontSize: 9, color: 'var(--n-475569)', marginLeft: 6, fontWeight: 400 }}>Deterministic / Non-Agentic</span>
            <span className="palette-hint-icon" tabIndex={-1}>
              ⓘ
              <span className="palette-hint-tooltip">
                Adapters delegate to deterministic systems — no LLM inference.<br />
                Router → Adapter (skip Orchestrator for fully rule-based steps).<br />
                Orchestrator can mix Squads + Adapters in the same pipeline.
              </span>
            </span>
          </div>
          <div className="palette-list" style={{ marginTop: 4 }}>
            {ADAPTERS.map((a) => {
              const isValidNext = validNextTypes === null || validNextTypes.includes(a.type as ComponentType);
              return (
                <div
                  key={a.type}
                  className={`palette-item ${isValidNext ? '' : 'palette-item-dimmed'} ${validNextTypes && isValidNext ? 'palette-item-highlighted' : ''}`}
                  style={{ borderLeft: `3px solid ${isValidNext ? a.color : 'var(--n-2a2a35)'}`, opacity: isValidNext ? 1 : 0.4 }}
                  draggable={isValidNext}
                  onDragStart={(e) => isValidNext && onDragStart(e, a as PaletteComponent)}
                  title={isValidNext ? a.description : 'Adapters connect from Router or Orchestrator only'}
                >
                  <span className="palette-icon" style={{ color: isValidNext ? a.color : 'var(--n-3a3a4a)' }}>
                    {ICONS[a.type] ?? '⊙'}
                  </span>
                  <div className="palette-item-text">
                    <div className="palette-label" style={{ color: isValidNext ? '' : 'var(--n-3a3a4a)' }}>{a.label}</div>
                    <div className="palette-class">{a.abbClass}</div>
                  </div>
                  {validNextTypes && isValidNext && (
                    <span className="palette-valid-badge" style={{ color: a.color }}>✓</span>
                  )}
                  {validNextTypes && !isValidNext && (
                    <span className="palette-invalid-badge">✗</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* ── Static reference diagrams at the bottom ─ */}
          <div style={{ margin: '12px 0 0', borderTop: '1px solid var(--n-1e2535)' }} />
          <div className="palette-section-title" style={{ marginTop: 10 }}>
            K9-AIF Hierarchy
            <span className="palette-hint-icon" tabIndex={-1}>
              ⓘ
              <span className="palette-hint-tooltip">
                Intent Squad is optional — use before Router for non-deterministic routing.<br />
                Squad nodes start collapsed.<br />
                Click <strong>▶ N agents</strong> on a squad to expand its agents.<br />
                Click <strong>▼</strong> to collapse again.
              </span>
            </span>
          </div>
          <div className="palette-hierarchy">
            <div className="hier-line" style={{ color: COMPONENT_COLORS.intent_squad }}>⊕ Intent Orchestrator <span style={{ color: 'var(--n-4a4a6a)', fontSize: 9 }}>optional</span></div>
            <div className="hier-line hier-indent" style={{ color: COMPONENT_COLORS.squad }}>└ ◫ IntentSquad</div>
            <div className="hier-line hier-indent-2" style={{ color: COMPONENT_COLORS.agent }}>└ ◉ K9IntentAgent</div>
            <div className="hier-line" style={{ color: COMPONENT_COLORS.router }}>⇄ Router</div>
            <div className="hier-line hier-indent" style={{ color: COMPONENT_COLORS.orchestrator }}>└ ◈ Orchestrator / Adapter</div>
            <div className="hier-line hier-indent-2" style={{ color: COMPONENT_COLORS.squad }}>└ ◫ Squad  ▶</div>
            <div className="hier-line hier-indent-3" style={{ color: COMPONENT_COLORS.agent }}>└ ◉ Agent</div>
          </div>

          <div className="palette-section-title" style={{ marginTop: 10 }}>
            HIL — Human in the Loop
            <span className="palette-hint-icon" tabIndex={-1}>
              ⓘ
              <span className="palette-hint-tooltip">
                Event-driven orchestrator triggered by human actions via Kafka.<br />
                No Router needed — subscribes to HIL topics directly.<br />
                Drag to add a breakpoint where human judgment is required.
              </span>
            </span>
          </div>
          <div className="palette-hierarchy">
            <div className="hier-line" style={{ color: 'var(--n-475569)' }}>┄┄ Kafka HIL topic ┄┄</div>
            <div className="hier-line hier-indent" style={{ color: COMPONENT_COLORS.hil_orchestrator }}>◇ HIL Orchestrator <span style={{ color: 'var(--n-4a4a6a)', fontSize: 9 }}>event-driven</span></div>
            <div className="hier-line hier-indent-2" style={{ color: COMPONENT_COLORS.squad }}>└ ◫ HILSquad</div>
            <div className="hier-line hier-indent-3" style={{ color: COMPONENT_COLORS.agent }}>└ ◉ HILAgent</div>
          </div>
        </>
      )}

      {/* ── Project Info tab ───────────────────────── */}
      {tab === 'project' && (
        <>
          <SharedApplications />
          {/* Template picker — disabled while a project is loaded so picking
              a template can never silently overwrite in-progress work; only
              re-enabled once Clear resets project_name back to empty. */}
          <div className="palette-templates" style={{ paddingTop: 12 }}>
            <div className="palette-project-label">Start from template</div>
            {Boolean(project.project_name?.trim()) && (
              <div style={{ fontSize: 11, color: 'var(--n-8892a4)', marginBottom: 6, lineHeight: 1.5 }}>
                A project is loaded. Click <strong>Clear</strong> first to pick a different template.
              </div>
            )}
            <select
              className="palette-template-select"
              defaultValue=""
              disabled={Boolean(project.project_name?.trim())}
              onChange={async (e) => {
                const val = e.target.value;
                e.target.value = '';
                const t = val === 'surprise'
                  ? PROJECT_TEMPLATES[Math.floor(Math.random() * PROJECT_TEMPLATES.length)]
                  : PROJECT_TEMPLATES.find((x) => x.id === val);
                if (!t) return;
                setLastTemplate(t);
                setLastTemplateId(t.id);
                if (t.suggestion) setLastTemplateSuggestion(t.suggestion);
                // Reset spec/BPMN state when picking a template — a template
                // build is neither, and leaving canvasIsRuleBased stale
                // (true, from a prior BPMN import) would incorrectly skip
                // the auto-collapse step below for a template canvas too.
                setLastSpecFile(null);
                setLastBpmnFile(null);
                setCanvasIsRuleBased(false);
                setSpecImported(false);
                const updated = { ...project, project_name: t.name, domain: t.domain, description: t.description,
                  ...(t.vision       ? { vision:       t.vision }       : {}),
                  ...(t.current_state ? { current_state: t.current_state } : {}),
                  ...(t.target_goals  ? { target_goals:  t.target_goals }  : {}),
                  ...(t.scenario     ? { scenario:     t.scenario }     : {}),
                };
                setProject(updated);
                setTab('components');
                setGenerating(true);
                try {
                  if (t.suggestion) {
                    buildCanvas(t.suggestion);
                    onSwitchToCanvas?.();
                  } else {
                    const res = await fetch('/api/suggest', {
                      method: 'POST', headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(updated),
                    });
                    const data = await res.json();
                    if (data.suggestion) { buildCanvas(data.suggestion); onSwitchToCanvas?.(); }
                  }
                } catch { /* keep canvas */ }
                finally { setGenerating(false); }
              }}
            >
              <option value="" disabled>— pick a template —</option>
              <option value="surprise">🎲  Surprise me</option>
              {PROJECT_TEMPLATES.map((t: ProjectTemplate) => (
                <option key={t.id} value={t.id}>{t.icon}  {t.name}</option>
              ))}
            </select>
          </div>

          <div className="palette-platforms">
            <div className="palette-project-label">Platforms &amp; Frameworks</div>
            <div style={{ fontSize: 11, color: 'var(--n-94a3b8)', marginBottom: 4, marginTop: 8 }}>
              Pick current products in use — solution aligns with your stack
            </div>
            {/* IBM watsonx */}
            <button onClick={() => toggleSection('watsonx')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 0', marginTop: 8 }}>
              <span className="platform-group-label" style={{ color: '#4589ff', margin: 0 }}>IBM watsonx</span>
              <span style={{ color: 'var(--n-475569)', fontSize: 10 }}>{expandedSections['watsonx'] ? '▲' : '▼'}</span>
            </button>
            {expandedSections['watsonx'] && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4, paddingLeft: 4 }}>
                {([
                  { id: 'watsonx-assistant',   label: 'Assistant'   },
                  { id: 'watsonx-orchestrate', label: 'Orchestrate' },
                  { id: 'watsonx-governance',  label: 'Governance'  },
                  { id: 'watsonx-data',        label: 'Data'        },
                ] as const).map((p) => {
                  const active = project.platforms.includes(p.id);
                  return (
                    <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: active ? 'var(--n-8892a4)' : 'var(--n-64748b)' }}>
                      <input type="checkbox" checked={active} onChange={() => setProject({ ...project, platforms: active ? project.platforms.filter((x) => x !== p.id) : [...project.platforms, p.id] })} style={{ accentColor: '#4589ff', cursor: 'pointer' }} />
                      {p.label}
                    </label>
                  );
                })}
              </div>
            )}

            {/* Agent Frameworks */}
            <button onClick={() => toggleSection('frameworks')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 0', marginTop: 8 }}>
              <span className="platform-group-label" style={{ color: '#4a9660', margin: 0 }}>Agent Frameworks</span>
              <span style={{ color: 'var(--n-475569)', fontSize: 10 }}>{expandedSections['frameworks'] ? '▲' : '▼'}</span>
            </button>
            {expandedSections['frameworks'] && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4, paddingLeft: 4 }}>
                {AGENT_FRAMEWORKS.map((f) => {
                  const active = frameworkOf(project) === f.id;
                  return (
                    <label key={f.id} title={f.adapter ? `Generates ${f.adapter}` : 'Native K9-AIF squads'} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: active ? 'var(--n-cbd5e1)' : 'var(--n-64748b)' }}>
                      <input type="radio" name="agent-framework" checked={active} onChange={() => setProject(withFramework(project, f.id))} style={{ accentColor: f.color, cursor: 'pointer' }} />
                      {f.label}
                    </label>
                  );
                })}
              </div>
            )}
          {/* Messaging */}
            <button onClick={() => toggleSection('messaging')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 0', marginTop: 8 }}>
              <span className="platform-group-label" style={{ color: '#8b5cf6', margin: 0 }}>Messaging / Event Bus</span>
              <span style={{ color: 'var(--n-475569)', fontSize: 10 }}>{expandedSections['messaging'] ? '▲' : '▼'}</span>
            </button>
            {expandedSections['messaging'] && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4, paddingLeft: 4 }}>
                {(['Apache Kafka', 'IBM MQ', 'IBM Event Streams', 'AWS SQS', 'Azure Service Bus', 'Redpanda', 'None'] as const).map((item) => {
                  const active = (project.messaging_list ?? []).includes(item);
                  return (
                    <label key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: active ? 'var(--n-8892a4)' : 'var(--n-64748b)' }}>
                      <input type="checkbox" checked={active} onChange={() => {
                        const list: string[] = project.messaging_list ?? [];
                        setProject({ ...project, messaging_list: active ? list.filter((x) => x !== item) : [...list, item] });
                      }} style={{ accentColor: '#8b5cf6', cursor: 'pointer' }} />
                      {item}
                    </label>
                  );
                })}
              </div>
            )}

          {/* Database */}
            <button onClick={() => toggleSection('database')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 0', marginTop: 8 }}>
              <span className="platform-group-label" style={{ color: '#f59e0b', margin: 0 }}>Database</span>
              <span style={{ color: 'var(--n-475569)', fontSize: 10 }}>{expandedSections['database'] ? '▲' : '▼'}</span>
            </button>
            {expandedSections['database'] && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4, paddingLeft: 4 }}>
                {(['PostgreSQL', 'SQLite', 'MongoDB', 'IBM Db2', 'Oracle', 'MS SQL Server', 'None'] as const).map((item) => {
                  const active = (project.database_list ?? []).includes(item);
                  return (
                    <label key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: active ? 'var(--n-8892a4)' : 'var(--n-64748b)' }}>
                      <input type="checkbox" checked={active} onChange={() => {
                        const list: string[] = project.database_list ?? [];
                        setProject({ ...project, database_list: active ? list.filter((x) => x !== item) : [...list, item] });
                      }} style={{ accentColor: '#f59e0b', cursor: 'pointer' }} />
                      {item}
                    </label>
                  );
                })}
              </div>
            )}

          {/* Object Storage */}
            <button onClick={() => toggleSection('objectStorage')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 0', marginTop: 8 }}>
              <span className="platform-group-label" style={{ color: '#8b5cf6', margin: 0 }}>Object Storage</span>
              <span style={{ color: 'var(--n-475569)', fontSize: 10 }}>{expandedSections['objectStorage'] ? '▲' : '▼'}</span>
            </button>
            {expandedSections['objectStorage'] && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4, paddingLeft: 4 }}>
                {(['S3 / MinIO', 'IBM Cloud Object Storage', 'Local Filesystem', 'None'] as const).map((item) => {
                  const active = (project.object_storage_list ?? []).includes(item);
                  return (
                    <label key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: active ? 'var(--n-8892a4)' : 'var(--n-64748b)' }}>
                      <input type="checkbox" checked={active} onChange={() => {
                        const list: string[] = project.object_storage_list ?? [];
                        setProject({ ...project, object_storage_list: active ? list.filter((x) => x !== item) : [...list, item] });
                      }} style={{ accentColor: '#8b5cf6', cursor: 'pointer' }} />
                      {item}
                    </label>
                  );
                })}
              </div>
            )}

          {/* Docling / OCR */}
            <button onClick={() => toggleSection('docling')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 0', marginTop: 8 }}>
              <span className="platform-group-label" style={{ color: '#ec4899', margin: 0 }}>Docling / OCR</span>
              <span style={{ color: 'var(--n-475569)', fontSize: 10 }}>{expandedSections['docling'] ? '▲' : '▼'}</span>
            </button>
            {expandedSections['docling'] && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4, paddingLeft: 4 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: project.docling_enabled ? 'var(--n-8892a4)' : 'var(--n-64748b)' }}>
                  <input type="checkbox" checked={project.docling_enabled ?? false} onChange={() => {
                    setProject({ ...project, docling_enabled: !(project.docling_enabled ?? false) });
                  }} style={{ accentColor: '#ec4899', cursor: 'pointer' }} />
                  Enable Docling document normalization
                </label>
                <span style={{ fontSize: 10, color: 'var(--n-94a3b8)', paddingLeft: 4 }}>
                  Converts PDF, DOCX, images to .md before agents process them.
                  Requires a Docling server endpoint and an S3 output bucket.
                </span>
              </div>
            )}

          {/* Deployment Target */}
            <button onClick={() => toggleSection('deployment')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: '6px 0', marginTop: 8 }}>
              <span className="platform-group-label" style={{ color: '#10b981', margin: 0 }}>Deployment Target</span>
              <span style={{ color: 'var(--n-475569)', fontSize: 10 }}>{expandedSections['deployment'] ? '▲' : '▼'}</span>
            </button>
            {expandedSections['deployment'] && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4, paddingLeft: 4 }}>
                {(['On-Premises', 'IBM Cloud', 'AWS', 'Microsoft Azure', 'Google Cloud', 'Hybrid', 'Multi-Cloud'] as const).map((item) => {
                  const active = (project.deployment_list ?? []).includes(item);
                  return (
                    <label key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: active ? 'var(--n-8892a4)' : 'var(--n-64748b)' }}>
                      <input type="checkbox" checked={active} onChange={() => {
                        const list: string[] = project.deployment_list ?? [];
                        setProject({ ...project, deployment_list: active ? list.filter((x) => x !== item) : [...list, item] });
                      }} style={{ accentColor: '#10b981', cursor: 'pointer' }} />
                      {item}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

        </>
      )}

    </aside>
  );
}
