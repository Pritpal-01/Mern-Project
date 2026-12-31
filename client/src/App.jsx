import { Component, Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";

async function api(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = { ...options.headers };
  if (!isFormData && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  const response = await fetch(path, {
    ...options,
    credentials: "include",
    headers
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed.");
  return data;
}

function AuthPage({ mode, onLogin }) {
  const navigate = useNavigate();
  const location = useLocation();
  const registering = mode === "register";
  const requestedPath = new URLSearchParams(location.search).get("returnTo") || "/workspace";
  const returnTo = requestedPath.startsWith("/") && !requestedPath.startsWith("//") ? requestedPath : "/workspace";
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { user } = await api(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(values) });
      onLogin(user);
      navigate(returnTo);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="brand" to="/">{brandMark}</Link>
        <p className="eyebrow">{registering ? "START BUILDING" : "WELCOME BACK"}</p>
        <h1>{registering ? "Create your workspace" : "Sign in to Morrow"}</h1>
        <p className="muted">{registering ? "Turn what you know into useful AI tools." : "Your knowledge and AI tools are ready."}</p>
        <form onSubmit={submit} className="stack-form">
          {registering && <Field label="Your name"><input autoComplete="name" required maxLength="80" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} /></Field>}
          <Field label="Email"><input type="email" autoComplete="email" required value={values.email} onChange={(e) => setValues({ ...values, email: e.target.value })} /></Field>
          <Field label="Password"><input type="password" autoComplete={registering ? "new-password" : "current-password"} minLength="8" required value={values.password} onChange={(e) => setValues({ ...values, password: e.target.value })} /></Field>
          {error && <Notice kind="error">{error}</Notice>}
          <button className="button primary full" disabled={busy}>{busy ? "Please wait..." : registering ? "Create account" : "Sign in"}</button>
        </form>
        <p className="auth-switch">{registering ? "Already have an account?" : "New to Morrow?"}{" "}
          <Link to={`${registering ? "/login" : "/register"}${returnTo === "/workspace" ? "" : `?returnTo=${encodeURIComponent(returnTo)}`}`}>{registering ? "Sign in" : "Create an account"}</Link>
        </p>
      </section>
      <aside className="auth-art">
        <div className="art-shape shape-a" /><div className="art-shape shape-b" />
        <div className="art-copy">
          <p className="eyebrow">KNOWLEDGE, PUT TO WORK</p>
          <h2>Make your expertise<br />go further.</h2>
          <p>Build focused AI tools with the knowledge you already have.</p>
        </div>
        <div className="art-note"><span className="note-icon">✳</span><span><b>Your ideas, in motion</b><small>One workspace for knowledge, flows, and agents.</small></span></div>
      </aside>
    </main>
  );
}

const brandMark = <><span className="brand-symbol">m</span> morrow</>;

function LandingPage({ user }) {
  const startPath = user ? "/workspace" : "/register";
  const signInPath = user ? "/workspace" : "/login";

  return <main className="landing-page">
    <header className="landing-nav">
      <Link className="brand" to="/" aria-label="Morrow Studio home">{brandMark}</Link>
      <nav aria-label="Main navigation">
        <a href="#platform">Platform</a>
        <a href="#how-it-works">How it works</a>
        <a href="#your-ai">AI options</a>
      </nav>
      <div className="landing-nav-actions">
        <Link className="landing-sign-in" to={signInPath}>{user ? "Workspace" : "Sign in"}</Link>
        <Link className="button primary" to={startPath}>{user ? "Open workspace" : "Get started"} <span>→</span></Link>
      </div>
    </header>

    <section className="landing-hero">
      <div className="landing-copy">
        <p className="landing-eyebrow"><span /> YOUR KNOWLEDGE, PUT TO WORK</p>
        <h1>Turn what you know into <em>AI tools people can use.</em></h1>
        <p className="landing-lede">Build focused Flows, Copilots, and Agents from your expertise, then bring them together in a Suite you can share.</p>
        <div className="landing-hero-actions">
          <Link className="button primary" to={startPath}>{user ? "Go to your workspace" : "Create your free workspace"} <span>→</span></Link>
          <a className="landing-secondary-link" href="#platform">Explore the platform <span>↓</span></a>
        </div>
        <p className="landing-key-note"><span>✦</span> Bring your own OpenAI key or start with free shared-key usage.</p>
      </div>

      <div className="landing-demo" role="img" aria-label="A preview of the Morrow Studio workspace for building and publishing AI tools">
        <div className="landing-demo-glow" />
        <div className="demo-window">
          <div className="demo-window-bar"><span className="demo-brand-symbol">m</span><b>morrow studio</b><span className="demo-window-dots">•••</span></div>
          <div className="demo-workspace">
            <aside className="demo-sidebar">
              <small>YOUR WORKSPACE</small>
              <span className="demo-nav-active"><i>⌂</i> Overview</span>
              <span><i>▤</i> Knowledge</span>
              <span><i>⇢</i> Flows</span>
              <span><i>✳</i> Agents</span>
              <span><i>▦</i> Suites</span>
            </aside>
            <div className="demo-main">
              <div className="demo-greeting"><div><small>YOUR TOOLKIT</small><b>Ideas, meet action.</b></div><span className="demo-avatar">A</span></div>
              <div className="demo-stat-row"><span><small>Knowledge</small><b>03 sources</b></span><span><small>AI tools</small><b>04 ready</b></span></div>
              <div className="demo-flow-card">
                <div className="demo-card-heading"><span className="demo-flow-icon">⇢</span><span><small>SMARTFORM FLOW</small><b>Launch brief builder</b></span><i>Ready</i></div>
                <div className="demo-prompt"><small>START WITH A QUESTION</small><span>What are you creating today?</span></div>
                <div className="demo-progress"><span /><span /><span /></div>
                <div className="demo-card-footer"><span>Grounded in your brand playbook</span><b>Preview tool ↗</b></div>
              </div>
            </div>
          </div>
        </div>
        <div className="demo-float-card"><span className="demo-publish-icon">↗</span><span><small>READY TO SHARE</small><b>Your Suite, your way</b></span></div>
        <div className="demo-float-pill"><span>✦</span> Built around your knowledge</div>
      </div>
    </section>

    <section className="landing-platform" id="platform">
      <div className="landing-section-heading">
        <p className="landing-eyebrow">ONE WORKSPACE, MANY POSSIBILITIES</p>
        <h2>From what you know to what you can share.</h2>
        <p>Everything you need to shape your expertise into useful AI experiences.</p>
      </div>
      <div className="landing-feature-grid">
        <article className="landing-feature-card">
          <span className="landing-feature-icon sage">▤</span>
          <p className="landing-step-label">01 / KNOWLEDGE</p>
          <h3>Start with what you know</h3>
          <p>Gather your source material in Knowledgebases and give your tools a useful foundation.</p>
        </article>
        <article className="landing-feature-card">
          <span className="landing-feature-icon sky">⇢</span>
          <p className="landing-step-label">02 / BUILD</p>
          <h3>Make the right kind of tool</h3>
          <p>Create guided SmartForms, conversational Copilots, and Agents for focused tasks.</p>
        </article>
        <article className="landing-feature-card">
          <span className="landing-feature-icon sand">▦</span>
          <p className="landing-step-label">03 / SHARE</p>
          <h3>Bring your tools together</h3>
          <p>Package your Flows and Agents into a branded Suite and choose how people access it.</p>
        </article>
      </div>
    </section>

    <section className="landing-process" id="how-it-works">
      <div className="landing-process-inner">
        <div className="landing-process-intro">
          <p className="landing-eyebrow">A CLEAR PATH FROM IDEA TO TOOL</p>
          <h2>Build at your pace.<br /><em>Make it your own.</em></h2>
          <p>Keep your knowledge, your AI setup, and your published experiences in one place.</p>
          <Link className="button landing-light-button" to={startPath}>{user ? "Open your workspace" : "Start building"} <span>→</span></Link>
        </div>
        <div className="landing-process-steps">
          <article><span>01</span><div><h3>Collect your knowledge</h3><p>Organize source material for the work you want your tools to do.</p></div></article>
          <article><span>02</span><div><h3>Shape an experience</h3><p>Build a Flow or Agent and refine it in your workspace.</p></div></article>
          <article><span>03</span><div><h3>Publish a Suite</h3><p>Bundle tools into a shareable home for customers or your team.</p></div></article>
        </div>
      </div>
    </section>

    <section className="landing-ai" id="your-ai">
      <div className="landing-ai-mark">✦</div>
      <div>
        <p className="landing-eyebrow">YOUR AI, YOUR CHOICE</p>
        <h2>Use your own key, or choose shared usage.</h2>
        <p>Add your own OpenAI key for your tools. If you prefer the app’s shared key, eligible free usage and subscription options are available, with usage tracked in your workspace.</p>
      </div>
      <a className="button subtle" href="#how-it-works">See how it works <span>→</span></a>
    </section>

    <footer className="landing-footer">
      <Link className="brand" to="/" aria-label="Morrow Studio home">{brandMark}</Link>
      <p>Make your expertise go further.</p>
      <div><Link to="/login">Sign in</Link><Link to={startPath}>{user ? "Workspace" : "Create account"}</Link></div>
      <small>© {new Date().getFullYear()} Morrow Studio</small>
    </footer>
  </main>;
}

const navigation = [
  { id: "overview", label: "Overview", icon: "⌂", group: "WORKSPACE" },
  { id: "openai-key", label: "OpenAI API key", icon: "⚿", group: "WORKSPACE" },
  { id: "plan", label: "Plan & usage", icon: "◷", group: "WORKSPACE" },
  { id: "knowledge", label: "Knowledgebases", icon: "▤", group: "BUILD" },
  { id: "flows", label: "Flows", icon: "⇢", group: "BUILD" },
  { id: "agents", label: "Agents", icon: "✳", group: "BUILD" },
  { id: "suites", label: "Suites", icon: "▦", group: "PUBLISH" },
  { id: "purchases", label: "My purchases", icon: "◈", group: "PUBLISH" },
  { id: "sales", label: "Buyers & logs", icon: "◷", group: "PUBLISH" },
  { id: "usage", label: "Usage & runs", icon: "◷", group: "PUBLISH" }
];

function Field({ label, children, hint }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

function Notice({ kind = "info", children }) {
  return <div className={`notice ${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</div>;
}

function EmptyState({ icon, title, description }) {
  return <div className="empty-state"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{description}</p></div>;
}

function StatCard({ label, value, note, icon }) {
  return <article className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon">{icon}</span></div><strong>{value ?? "—"}</strong><small>{note}</small></article>;
}

function Workspace({ user, onLogout }) {
  const [page, setPage] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get("page");
    const allowedPages = ["suites", "plan", "openai-key"];
    if (user.role === "admin") allowedPages.push("admin");
    return allowedPages.includes(requested) ? requested : "overview";
  });
  const [salesSuiteId, setSalesSuiteId] = useState("");
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState({ knowledge: [], flows: [], agents: [], suites: [], runs: [], summary: null });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const refresh = () => setRevision((value) => value + 1);
  const active = navigation.find((item) => item.id === page) || navigation[0];

  useEffect(() => {
    let activeRequest = true;
    setLoadError("");
    Promise.all([
      api("/api/workspace/summary"),
      api("/api/knowledge"),
      api("/api/flows"),
      api("/api/agents"),
      api("/api/suites"),
      api("/api/runs")
    ]).then(([summary, knowledge, flows, agents, suites, runs]) => {
      if (!activeRequest) return;
      setData({
        summary,
        knowledge: knowledge.items,
        flows: flows.items,
        agents: agents.items,
        suites: suites.items,
        runs: runs.items
      });
    }).catch((error) => {
      if (activeRequest) setLoadError(error.message);
    }).finally(() => {
      if (activeRequest) setLoading(false);
    });
    return () => { activeRequest = false; };
  }, [revision]);

  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
      onLogout();
    } catch (error) {
      setLoadError(error.message);
    }
  }

  function navigate(nextPage) {
    setPage(nextPage);
    if (nextPage !== "sales") setSalesSuiteId("");
    setMobileMenu(false);
  }

  function openSuiteSales(suiteId) {
    setSalesSuiteId(suiteId);
    setPage("sales");
    setMobileMenu(false);
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? "mobile-open" : ""}`}>
        <Link className="brand" to="/workspace">{brandMark}</Link>
        <div className="workspace-switch"><span className="workspace-avatar">{user.name[0]?.toUpperCase()}</span><span><b>My workspace</b><small>Personal space</small></span><span className="switch-chevron">⌄</span></div>
        {["WORKSPACE", "BUILD", "PUBLISH"].map((group) => (
          <div className="nav-group" key={group}>
            <p className="nav-heading">{group}</p>
            {navigation.filter((item) => item.group === group).map((item) => (
              <button key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => navigate(item.id)}>
                <span className="nav-icon">{item.icon}</span>{item.label}
                {item.id === "knowledge" && data.knowledge.length > 0 && <span className="nav-count">{data.knowledge.length}</span>}
              </button>
            ))}
          </div>
        ))}
        {user.role === "admin" && <button className={`nav-item admin-link ${page === "admin" ? "active" : ""}`} onClick={() => navigate("admin")}><span className="nav-icon">⚙</span>Admin console</button>}
        <div className="sidebar-bottom">
          <div className="profile"><div className="avatar">{user.name[0]?.toUpperCase()}</div><span><b>{user.name}</b><small>{user.email}</small></span></div>
          <button className="button subtle full" onClick={logout}>Sign out <span>↗</span></button>
          <div className="sidebar-footnote">Morrow Studio <span>·</span> Local workspace</div>
        </div>
      </aside>
      <main className="dashboard">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle navigation">☰</button>
          <span className="breadcrumb">My workspace <span>/</span> {active.label}</span>
          <div className="topbar-right"><span className="plan-tag">PERSONAL</span><div className="avatar small">{user.name[0]?.toUpperCase()}</div></div>
        </header>
        {loadError && <Notice kind="error">{loadError}</Notice>}
        {loading ? <div className="loading">Loading your workspace…</div> : (
          <>
            {page === "overview" && <Overview data={data} user={user} onNavigate={navigate} />}
            {page === "openai-key" && <OpenAiKeyPage />}
            {page === "plan" && <PlanPage />}
            {page === "knowledge" && <KnowledgePage items={data.knowledge} onChanged={refresh} />}
            {page === "flows" && <FlowsPage items={data.flows} knowledge={data.knowledge} onChanged={refresh} />}
            {page === "agents" && <AgentsPage items={data.agents} knowledge={data.knowledge} onChanged={refresh} />}
            {page === "suites" && <SuitesPage items={data.suites} flows={data.flows} agents={data.agents} onChanged={refresh} onViewSales={openSuiteSales} />}
            {page === "purchases" && <PurchasesPage />}
            {page === "sales" && <SalesPage suiteId={salesSuiteId} />}
            {page === "usage" && <UsagePage items={data.runs} />}
            {page === "admin" && user.role === "admin" && <AdminErrorBoundary><AdminPage /></AdminErrorBoundary>}
          </>
        )}
      </main>
    </div>
  );
}

function PageHeading({ eyebrow, title, description, action }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="muted">{description}</p></div>{action}</div>;
}

function Overview({ data, user, onNavigate }) {
  const counts = data.summary?.counts || {};
  const recent = data.summary?.recentRuns || [];
  return (
    <div className="page-content">
      <PageHeading eyebrow="YOUR AI WORKSPACE" title={`Good to see you, ${user.name.split(" ")[0]}`} description="Build useful AI tools from your knowledge and workflows." action={<button className="button primary" onClick={() => onNavigate("flows")}>Create a Flow <span>＋</span></button>} />
      <section className="stats">
        <StatCard label="Knowledgebases" value={counts.knowledgeBases} note="Sources of expertise" icon="▤" />
        <StatCard label="Flows" value={counts.flows} note="Guided AI workflows" icon="⇢" />
        <StatCard label="Agents" value={counts.agents} note="Conversational helpers" icon="✳" />
        <StatCard label="AI runs" value={counts.runs} note="Successful generations" icon="◷" />
      </section>
      <section className="quick-grid">
        <article className="panel quick-panel"><div className="section-title"><div><p className="eyebrow">GET STARTED</p><h2>Build your AI toolkit</h2></div></div>
          <div className="quick-actions">
            <button onClick={() => onNavigate("knowledge")}><span className="quick-icon sage">▤</span><span><b>Add knowledge</b><small>Bring in notes and reference text</small></span><i>→</i></button>
            <button onClick={() => onNavigate("flows")}><span className="quick-icon sky">⇢</span><span><b>Create a Flow</b><small>Turn a repeatable task into a tool</small></span><i>→</i></button>
            <button onClick={() => onNavigate("agents")}><span className="quick-icon sand">✳</span><span><b>Build an Agent</b><small>Give an assistant a job and context</small></span><i>→</i></button>
          </div>
        </article>
        <article className="panel recent-panel"><div className="section-title"><div><p className="eyebrow">ACTIVITY</p><h2>Recent runs</h2></div><button className="text-button" onClick={() => onNavigate("usage")}>View history →</button></div>
          {recent.length ? recent.map((run) => <div className="recent-row" key={run._id}><span className="run-dot">{run.assetType === "agent" ? "✳" : "⇢"}</span><span><b>{run.assetName}</b><small>{run.assetType} · {new Date(run.createdAt).toLocaleString()}</small></span><i className="run-status">Done</i></div>) : <p className="muted small-copy">Your AI activity will appear here after you run a Flow or chat with an Agent.</p>}
        </article>
      </section>
      <div className="info-banner"><span>✦</span><p><b>Bring your own OpenAI key or use Morrow AI.</b> Personal keys take priority. Without one, use the monthly free allowance for your own tools; Morrow subscribers get a larger balance and can run Suites.</p><button className="text-button" onClick={() => onNavigate("openai-key")}>Set up key →</button></div>
    </div>
  );
}

function OpenAiKeyPage() {
  const [apiKey, setApiKey] = useState("");
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api("/api/workspace/openai-key")
      .then((result) => { if (active) setStatus(result); })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  async function saveKey(event) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api("/api/workspace/openai-key", {
        method: "PUT",
        body: JSON.stringify({ apiKey })
      });
      setStatus(result);
      setApiKey("");
      setNotice("Your OpenAI API key was verified and saved successfully.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeKey() {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api("/api/workspace/openai-key", { method: "DELETE" });
      setStatus(result);
      setApiKey("");
      setNotice("Your saved OpenAI API key was removed.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="page-content">
    <PageHeading eyebrow="PROVIDER CONNECTION" title="OpenAI API key" description="Your personal key takes priority for your Flows, Agents, and published Suites." />
    {error && <Notice kind="error">{error}</Notice>}
    {notice && <Notice>{notice}</Notice>}
    <section className="panel form-panel">
      <div className="section-title"><div><p className="eyebrow">PRIVATE CREDENTIAL</p><h2>{status?.configured ? "Key connected" : "Connect your key"}</h2></div><span className="tag">{status?.configured ? `Saved · ending ${status.lastFour}` : "Not connected"}</span></div>
      <p className="small-copy muted">Your key is encrypted before it is stored and is never returned to the browser. Personal keys are always used first. Without one, you can use the app's shared key for your own tools with the monthly free allowance; a Morrow subscription enables shared-key runs for Suites and includes a larger token balance. Personal-key runs are billed by OpenAI to your account.</p>
      <form className="stack-form" onSubmit={saveKey}>
        <Field label={status?.configured ? "Replace API key" : "API key"} hint="We'll verify it before saving. If model listing is restricted, a one-token test request may incur a tiny provider charge. Saving replaces the current key.">
          <input type="password" autoComplete="new-password" maxLength="512" required value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="Paste your OpenAI API key" />
        </Field>
        <div className="form-actions"><button className="button primary" disabled={busy || !apiKey.trim()}>{busy ? "Verifying…" : status?.configured ? "Verify & replace key" : "Verify & save key"}</button>{status?.configured && <button className="button subtle" type="button" disabled={busy} onClick={removeKey}>Remove key</button>}</div>
      </form>
    </section>
  </div>;
}

function PlanPage() {
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");

  async function loadPlan() {
    const result = await api("/api/billing/plan");
    setPlan(result);
  }

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const params = new URLSearchParams(window.location.search);
        const sessionId = params.get("session_id");
        if (params.get("checkout") === "success" && sessionId) {
          await api(`/api/billing/plan/verify/${encodeURIComponent(sessionId)}`, { method: "POST" });
          window.history.replaceState({}, "", "/workspace?page=plan");
          if (active) setNotice("Checkout was verified. Your subscription or token balance may take a moment to update.");
        } else if (params.get("checkout") === "cancelled") {
          window.history.replaceState({}, "", "/workspace?page=plan");
          if (active) setNotice("Checkout was cancelled; no payment was made.");
        }
        const result = await api("/api/billing/plan");
        if (active) setPlan(result);
      } catch (err) {
        if (active) setError(err.message);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  async function startCheckout(path) {
    setBusy(path); setError(""); setNotice("");
    try {
      const { url } = await api(path, { method: "POST" });
      window.location.assign(url);
    } catch (err) {
      setError(err.message);
      setBusy("");
    }
  }

  async function manageBilling() {
    setBusy("portal"); setError(""); setNotice("");
    try {
      const { url } = await api("/api/billing/plan/portal", { method: "POST" });
      window.location.assign(url);
    } catch (err) {
      setError(err.message);
      setBusy("");
    }
  }

  async function refreshPlan() {
    setError(""); setNotice("");
    try { await loadPlan(); } catch (err) { setError(err.message); }
  }

  const stripeReady = Boolean(plan?.stripeConfigured && plan?.stripeWebhookConfigured);

  return <div className="page-content">
    <PageHeading eyebrow="MORROW BILLING" title="Plan & usage" description="Manage your Morrow subscription and app-provided AI token balance." action={<button className="button subtle" disabled={!plan} onClick={refreshPlan}>Refresh</button>} />
    {error && <Notice kind="error">{error}</Notice>}
    {notice && <Notice>{notice}</Notice>}
    {!plan ? <p className="muted small-copy">Loading plan and usage…</p> : <>
      <section className="stats">
        <StatCard label="Morrow plan" value={plan.active ? "Active" : "Free"} note={plan.status === "inactive" ? "No active subscription" : plan.status} icon="◷" />
        <StatCard
          label={plan.active ? "Included tokens left" : "Free tokens left"}
          value={(plan.active ? plan.includedTokensRemaining : plan.freeTokensRemaining).toLocaleString()}
          note={plan.active
            ? `${plan.includedTokens.toLocaleString()} tokens each paid month`
            : `${plan.freeMonthlyTokens.toLocaleString()} tokens each month for your own tools`}
          icon="✦"
        />
        <StatCard label="Top-up tokens" value={plan.topUpTokensRemaining.toLocaleString()} note="Purchased shared-key balance" icon="＋" />
        <StatCard label="Flows + Agents" value={`${plan.ownAssetCount} / ${plan.freeAssetLimit}`} note={plan.active ? "Paid plan: no creation cap" : "Free plan combined limit"} icon="⇢" />
      </section>
      <section className="panel section-block">
        <div className="section-title"><div><p className="eyebrow">MORROW SUBSCRIPTION</p><h2>{plan.active ? "Your plan is active" : "Upgrade your workspace"}</h2></div><span className="tag">{formatMoney(plan.planPriceCents)} / month</span></div>
        <p className="small-copy muted">Free accounts can create up to {plan.freeAssetLimit} Flows and Agents combined and get {plan.freeMonthlyTokens.toLocaleString()} shared-key tokens each month for their own tools, or use a personal OpenAI key. The Morrow plan removes that creation limit, enables paid Suite selling, and includes {plan.includedTokens.toLocaleString()} shared-key tokens each month. Suite purchases remain separate.</p>
        {!plan.globalKeyConfigured && <Notice kind="error">The app administrator has not configured the shared AI_API_KEY. Personal keys still work; shared-key runs need that server setting.</Notice>}
        {!plan.stripeConfigured && <Notice kind="error">Stripe billing is not configured. Add STRIPE_SECRET_KEY before subscribing or buying token top-ups.</Notice>}
        {plan.stripeConfigured && !plan.stripeWebhookConfigured && <Notice kind="error">Add STRIPE_WEBHOOK_SECRET and configure the Stripe webhook before subscribing or buying token top-ups.</Notice>}
        <div className="form-actions">
          {!plan.active && <button className="button primary" disabled={Boolean(busy) || !stripeReady} onClick={() => startCheckout("/api/billing/plan/checkout")}>{busy ? "Opening Stripe…" : `Subscribe · ${formatMoney(plan.planPriceCents)} / month`}</button>}
          {plan.active && <button className="button primary" disabled={Boolean(busy) || !plan.globalKeyConfigured || !stripeReady} onClick={() => startCheckout("/api/billing/tokens/checkout")}>{busy ? "Opening Stripe…" : `Buy ${plan.topUpTokens.toLocaleString()} tokens · ${formatMoney(plan.topUpPriceCents)}`}</button>}
          {plan.hasStripeCustomer && <button className="button subtle" disabled={Boolean(busy)} onClick={manageBilling}>{busy === "portal" ? "Opening…" : "Manage billing"}</button>}
        </div>
      </section>
      <Notice>Shared-key usage counts prompt and completion tokens. Free tokens reset monthly and only cover your own Flows and Agents; after they run out, add a personal key or subscribe. Morrow subscribers use their included balance first, then purchased top-up tokens. A personal API key always takes priority and is billed directly by OpenAI.</Notice>
      {plan.currentPeriodEnd && <p className="small-copy muted">Current billing period ends {new Date(plan.currentPeriodEnd).toLocaleDateString()}.</p>}
    </>}
  </div>;
}

function KnowledgePage({ items, onChanged }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [uploadFile, setUploadFile] = useState(null);
  const fileInput = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedBase = items.find((item) => item._id === selected) || items[0];
  useEffect(() => { if (!selected && items[0]) setSelected(items[0]._id); }, [items, selected]);

  async function createBase(event) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const { item } = await api("/api/knowledge", { method: "POST", body: JSON.stringify({ name, description }) });
      setName(""); setDescription(""); setSelected(item._id); onChanged();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function addSource(event) {
    event.preventDefault();
    if (!selectedBase) return;
    setBusy(true); setError("");
    try {
      let body;
      if (uploadFile) {
        body = new FormData();
        body.append("file", uploadFile);
        body.append("title", title);
      } else {
        body = JSON.stringify({ title, content });
      }
      await api(`/api/knowledge/${selectedBase._id}/documents`, { method: "POST", body });
      setTitle(""); setContent(""); setUploadFile(null);
      if (fileInput.current) fileInput.current.value = "";
      onChanged();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function removeBase(id) {
    if (!window.confirm("Delete this knowledgebase and unlink it from your Flows and Agents?")) return;
    try { await api(`/api/knowledge/${id}`, { method: "DELETE" }); setSelected(""); onChanged(); } catch (err) { setError(err.message); }
  }
  function loadTextFile(file) {
    if (!file) return;
    if (!/\.(txt|md|csv|pdf|xlsx)$/i.test(file.name)) { setError("Choose a .txt, .md, .csv, .pdf, or .xlsx file."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("Files must be 10 MB or smaller."); return; }
    setUploadFile(file); setTitle(file.name); setContent(""); setError("");
  }

  return <div className="page-content">
    <PageHeading eyebrow="YOUR SOURCE MATERIAL" title="Knowledgebases" description="Keep trusted reference material ready for your Flows and Agents." action={<span className="count-pill">{items.length} {items.length === 1 ? "base" : "bases"}</span>} />
    {error && <Notice kind="error">{error}</Notice>}
    <div className="two-column">
      <section className="panel form-panel"><div className="section-title"><div><p className="eyebrow">NEW COLLECTION</p><h2>Create a knowledgebase</h2></div></div>
        <form className="stack-form" onSubmit={createBase}>
          <Field label="Name"><input required maxLength="100" placeholder="Product handbook" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Description"><input maxLength="500" placeholder="What this collection contains" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <button className="button primary" disabled={busy}>Create knowledgebase</button>
        </form>
      </section>
      <section className="panel source-panel"><div className="section-title"><div><p className="eyebrow">ADD CONTEXT</p><h2>Add a source</h2></div></div>
        {selectedBase ? <form className="stack-form" onSubmit={addSource}>
          <Field label="Save to"><select value={selectedBase._id} onChange={(e) => setSelected(e.target.value)}>{items.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></Field>
          <Field label="Source title"><input required maxLength="160" placeholder="Getting started guide" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Text content" hint={uploadFile ? "The selected file will be extracted on the server." : "Paste text or import a file. Extracted text is limited to 500,000 characters per source."}><textarea required={!uploadFile} disabled={Boolean(uploadFile)} rows="5" maxLength="500000" placeholder="Paste useful reference text here…" value={content} onChange={(e) => setContent(e.target.value)} /></Field>
          {uploadFile && <div className="selected-file"><span>Selected: <b>{uploadFile.name}</b> ({(uploadFile.size / (1024 * 1024)).toFixed(2)} MB)</span><button type="button" className="text-button" onClick={() => { setUploadFile(null); setTitle(""); if (fileInput.current) fileInput.current.value = ""; }}>Remove</button></div>}
          <div className="form-actions"><label className="button subtle file-button">Choose file (up to 10 MB)<input ref={fileInput} type="file" accept=".txt,.md,.csv,.pdf,.xlsx,text/plain,text/markdown,text/csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => loadTextFile(e.target.files?.[0])} /></label><button className="button primary" disabled={busy}>{busy ? "Adding source…" : "Add source"}</button></div>
        </form> : <EmptyState icon="▤" title="Create a knowledgebase first" description="Make a collection, then paste text or upload a supported file." />}
      </section>
    </div>
    <section className="section-block"><div className="section-title"><div><p className="eyebrow">LIBRARY</p><h2>Your knowledge</h2></div></div>
      {items.length ? <div className="card-grid">{items.map((item) => <article className="asset-card" key={item._id}>
        <div className="asset-card-top"><span className="asset-icon sage">▤</span><button className="icon-button danger-text" onClick={() => removeBase(item._id)} aria-label={`Delete ${item.name}`}>×</button></div>
        <h3>{item.name}</h3><p>{item.description || "No description yet."}</p>
        <div className="card-meta"><span>{item.documents.length} sources</span><span>Updated {new Date(item.updatedAt).toLocaleDateString()}</span></div>
        {item.documents.length > 0 && <details className="source-list"><summary>View source titles</summary>{item.documents.map((doc) => <p key={doc._id}>{doc.title}</p>)}</details>}
      </article>)}</div> : <EmptyState icon="▤" title="No knowledgebases yet" description="Create your first collection to give your AI tools useful context." />}
    </section>
    <p className="small-copy muted">Supported sources: pasted text, .txt, .md, .csv, selectable-text .pdf, and .xlsx. Uploads are limited to 10 MB each; extracted text is limited to 500,000 characters per file and 8 MB per knowledgebase. Scanned PDFs require OCR and are not supported.</p>
  </div>;
}

function assetFieldName(label, index) {
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 36);
  return /^[a-z]/.test(key) ? key : `field_${index + 1}`;
}

function FlowsPage({ items, knowledge, onChanged }) {
  const [form, setForm] = useState({ name: "", description: "", mode: "form", prompt: "", fieldLabels: "", knowledgeBaseId: "", starterText: "", inputPlaceholder: "" });
  const [steps, setSteps] = useState([{ title: "Draft", instructions: "" }]);
  const [selectedId, setSelectedId] = useState("");
  const [values, setValues] = useState({});
  const [stepIndex, setStepIndex] = useState(0);
  const [message, setMessage] = useState("");
  const [copilotMessages, setCopilotMessages] = useState([]);
  const [output, setOutput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [chatError, setChatError] = useState("");
  const [editingId, setEditingId] = useState("");
  const selected = items.find((item) => item._id === selectedId) || items[0];

  async function createFlow(event) {
    event.preventDefault(); setBusy(true); setError("");
    const fields = form.mode === "form" ? form.fieldLabels.split(",").map((label, index) => label.trim()).filter(Boolean).map((label, index) => ({ name: assetFieldName(label, index), label })) : [];
    const aiSteps = form.mode === "form" ? steps : [{ title: "Conversation", instructions: form.prompt }];
    const prompt = form.mode === "form" ? aiSteps[0]?.instructions || "" : form.prompt;
    try {
      const { item } = await api(editingId ? `/api/flows/${editingId}` : "/api/flows", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify({
          name: form.name, description: form.description, mode: form.mode, prompt, steps: aiSteps, fields,
          knowledgeBaseId: form.knowledgeBaseId || null,
          conversationStarters: form.starterText.split("\n").map((starter) => starter.trim()).filter(Boolean),
          inputPlaceholder: form.inputPlaceholder
        })
      });
      setForm({ name: "", description: "", mode: "form", prompt: "", fieldLabels: "", knowledgeBaseId: "", starterText: "", inputPlaceholder: "" });
      setSteps([{ title: "Draft", instructions: "" }]);
      setEditingId(""); setSelectedId(item._id); setValues({}); setStepIndex(0); setCopilotMessages([]); onChanged();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  function editFlow(item) {
    setEditingId(item._id);
    setForm({
      name: item.name, description: item.description || "", mode: item.mode, prompt: item.prompt,
      fieldLabels: item.fields.map((field) => field.label).join(", "),
      knowledgeBaseId: item.knowledgeBase?._id || item.knowledgeBase || "",
      starterText: (item.conversationStarters || []).join("\n"),
      inputPlaceholder: item.inputPlaceholder || ""
    });
    setSteps(item.steps?.length ? item.steps.map((step) => ({ title: step.title, instructions: step.instructions })) : [{ title: "Generate", instructions: item.prompt }]);
    setSelectedId(item._id);
    setError("");
  }
  function cancelEdit() {
    setEditingId("");
    setForm({ name: "", description: "", mode: "form", prompt: "", fieldLabels: "", knowledgeBaseId: "", starterText: "", inputPlaceholder: "" });
    setSteps([{ title: "Draft", instructions: "" }]);
  }
  async function runFlow(event) {
    event.preventDefault(); if (!selected) return;
    setBusy(true); setError(""); setOutput("");
    try {
      const result = await api(`/api/flows/${selected._id}/run`, {
        method: "POST", body: JSON.stringify({ values })
      });
      setOutput(result.steps?.length > 1
        ? result.steps.map((step, index) => `${index + 1}. ${step.title}\n${step.output}`).join("\n\n")
        : result.output);
      onChanged();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function submitCopilot(text) {
    if (!selected || !text.trim()) return;
    const nextMessages = [...copilotMessages, { role: "user", content: text.trim() }];
    setCopilotMessages(nextMessages); setMessage(""); setBusy(true); setChatError("");
    try {
      const result = await api(`/api/flows/${selected._id}/run`, {
        method: "POST", body: JSON.stringify({ messages: nextMessages })
      });
      setCopilotMessages([...nextMessages, { role: "assistant", content: result.output }]);
      onChanged();
    } catch (err) {
      setCopilotMessages(copilotMessages);
      setMessage(text.trim());
      setChatError(err.message);
    } finally { setBusy(false); }
  }
  async function runCopilot(event) {
    event.preventDefault();
    await submitCopilot(message);
  }
  function chooseFlow(id) {
    setSelectedId(id); setValues({}); setStepIndex(0); setOutput(""); setMessage("");
    setCopilotMessages([]); setChatError(""); setError("");
  }
  function nextQuestion() {
    const current = selected?.fields[stepIndex];
    if (current?.required && !values[current.name]?.trim()) {
      setError(`Please answer: ${current.label}.`);
      return;
    }
    setError("");
    setStepIndex((index) => Math.min(index + 1, selected.fields.length - 1));
  }
  async function deleteFlow(id) {
    if (!window.confirm("Delete this Flow?")) return;
    try { await api(`/api/flows/${id}`, { method: "DELETE" }); setSelectedId(""); onChanged(); } catch (err) { setError(err.message); }
  }

  return <div className="page-content">
    <PageHeading eyebrow="DESIGN A WORKFLOW" title="Flows" description="Turn repeatable work into guided form-based or Copilot-style AI tools." action={<span className="count-pill">{items.length} flows</span>} />
    {error && <Notice kind="error">{error}</Notice>}
    <div className="two-column">
      <section className="panel form-panel"><div className="section-title"><div><p className="eyebrow">FLOW BUILDER</p><h2>{editingId ? "Edit Flow" : "Create a Flow"}</h2></div>{editingId && <button className="text-button" type="button" onClick={cancelEdit}>Cancel</button>}</div>
        <form className="stack-form" onSubmit={createFlow}>
          <Field label="Flow name"><input required maxLength="100" placeholder="Product description writer" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Short description"><input maxLength="500" placeholder="What will this Flow help with?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Experience"><select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}><option value="form">SmartForm — step-by-step questions</option><option value="copilot">Copilot — conversational chat</option></select></Field>
          {form.mode === "form" ? <>
            <Field label="SmartForm questions" hint="Comma-separated questions, shown one at a time in this order."><input placeholder="Product name, Audience, Tone" value={form.fieldLabels} onChange={(e) => setForm({ ...form, fieldLabels: e.target.value })} /></Field>
            <div className="builder-steps"><div className="builder-steps-head"><span>AI prompt steps <small>Run in order; each step can use the previous step’s result.</small></span><button type="button" className="text-button" disabled={steps.length >= 10} onClick={() => setSteps([...steps, { title: `Step ${steps.length + 1}`, instructions: "" }])}>＋ Add step</button></div>
              {steps.map((step, index) => <div className="builder-step" key={index}><div className="builder-step-title"><b>{index + 1}</b><input aria-label={`Step ${index + 1} title`} maxLength="100" value={step.title} onChange={(e) => setSteps(steps.map((item, stepNumber) => stepNumber === index ? { ...item, title: e.target.value } : item))} /><button type="button" className="icon-button danger-text" disabled={steps.length === 1} onClick={() => setSteps(steps.filter((_, stepNumber) => stepNumber !== index))} aria-label={`Remove step ${index + 1}`}>×</button></div><textarea required rows="3" maxLength="8000" placeholder="Describe what this AI step should produce…" value={step.instructions} onChange={(e) => setSteps(steps.map((item, stepNumber) => stepNumber === index ? { ...item, instructions: e.target.value } : item))} /></div>)}
              <small className="builder-hint">Use {"{{field_key}}"} for answers and {"{{previous_output}}"} for the prior step’s result.</small>
            </div>
          </> : <>
            <Field label="Copilot instructions" hint="Define the assistant’s role, tone, knowledge, and boundaries."><textarea required rows="5" maxLength="8000" placeholder="You are a helpful specialist. Ask questions when you need more context…" value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} /></Field>
            <Field label="Conversation starters" hint="Optional; add one suggested prompt per line, up to 4."><textarea rows="3" maxLength="500" placeholder={"Help me outline a launch plan\nReview my draft"} value={form.starterText} onChange={(e) => setForm({ ...form, starterText: e.target.value })} /></Field>
            <Field label="Chat input placeholder"><input maxLength="100" placeholder="Ask your Copilot…" value={form.inputPlaceholder} onChange={(e) => setForm({ ...form, inputPlaceholder: e.target.value })} /></Field>
          </>}
          <Field label="Knowledgebase (optional)"><select value={form.knowledgeBaseId} onChange={(e) => setForm({ ...form, knowledgeBaseId: e.target.value })}><option value="">No knowledgebase</option>{knowledge.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></Field>
          <button className="button primary" disabled={busy}>{editingId ? "Save changes" : "Save Flow"}</button>
        </form>
      </section>
      <section className="panel tester-panel"><div className="section-title"><div><p className="eyebrow">TRY IT OUT</p><h2>Test a Flow</h2></div></div>
        {selected ? <>
          <Field label="Choose a Flow"><select value={selected._id} onChange={(e) => chooseFlow(e.target.value)}>{items.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></Field>
          {selected.mode === "copilot" ? <>
            <div className="copilot-thread">
              {!copilotMessages.length && <div className="chat-empty"><span>◉</span><b>{selected.name}</b><p>{selected.description || "Start a conversation with your Copilot."}</p></div>}
              {copilotMessages.map((entry, index) => <div className={`chat-message ${entry.role}`} key={`${index}-${entry.role}`}>{entry.content}</div>)}
              {busy && <div className="chat-typing">Working through your request…</div>}
            </div>
            {!copilotMessages.length && selected.conversationStarters?.length > 0 && <div className="starter-list">{selected.conversationStarters.map((starter) => <button key={starter} type="button" disabled={busy} onClick={() => submitCopilot(starter)}>{starter} <span>↗</span></button>)}</div>}
            {chatError && <Notice kind="error">{chatError}</Notice>}
            <form className="chat-compose" onSubmit={runCopilot}><textarea rows="2" maxLength="4000" required placeholder={selected.inputPlaceholder || "Ask your Copilot…"} value={message} onChange={(e) => setMessage(e.target.value)} /><button className="button primary" disabled={busy || !message.trim()}>{busy ? "Thinking…" : "Send ↗"}</button></form>
          </> : <>
            <form className="stack-form smartform-runner" onSubmit={runFlow}>
              {selected.fields.length > 0 ? <>
                <div className="smartform-progress"><span>QUESTION {stepIndex + 1} OF {selected.fields.length}</span><div className="progress"><i style={{ width: `${((stepIndex + 1) / selected.fields.length) * 100}%` }} /></div></div>
                <Field label={selected.fields[stepIndex]?.label || "Question"}><input autoFocus required={selected.fields[stepIndex]?.required} value={values[selected.fields[stepIndex]?.name] || ""} onChange={(e) => setValues({ ...values, [selected.fields[stepIndex]?.name]: e.target.value })} /></Field>
                <div className="smartform-actions">{stepIndex > 0 && <button className="button subtle" type="button" onClick={() => { setError(""); setStepIndex((index) => Math.max(index - 1, 0)); }}>← Back</button>}
                  {stepIndex < selected.fields.length - 1 ? <button className="button primary" type="button" onClick={nextQuestion}>Continue →</button> : <button className="button primary" disabled={busy}>{busy ? "Generating…" : "Generate result ↗"}</button>}
                </div>
              </> : <button className="button primary" disabled={busy}>{busy ? "Generating…" : "Run SmartForm ↗"}</button>}
            </form>
            {output && <div className="generated-output"><p className="eyebrow">GENERATED RESULT</p><pre>{output}</pre></div>}
          </>}
        </> : <EmptyState icon="⇢" title="Save a Flow to test it" description="Choose a SmartForm or Copilot and configure its prompts." />}
      </section>
    </div>
    <section className="section-block"><div className="section-title"><div><p className="eyebrow">YOUR WORKFLOWS</p><h2>Saved Flows</h2></div></div>
      {items.length ? <div className="card-grid">{items.map((item) => <article className={`asset-card ${selected?._id === item._id ? "selected-card" : ""}`} key={item._id}>
        <div className="asset-card-top"><span className="asset-icon sky">⇢</span><button className="icon-button danger-text" onClick={() => deleteFlow(item._id)} aria-label={`Delete ${item.name}`}>×</button></div>
        <h3>{item.name}</h3><p>{item.description || "No description yet."}</p>
        <div className="tag-row"><span className="tag">{item.mode === "copilot" ? "Copilot" : "Guided form"}</span>{item.knowledgeBase && <span className="tag">{item.knowledgeBase.name}</span>}</div>
        <div className="card-actions"><button className="text-button card-link" onClick={() => editFlow(item)}>Edit</button><button className="text-button card-link" onClick={() => { setSelectedId(item._id); setOutput(""); }}>Test this Flow →</button></div>
      </article>)}</div> : <EmptyState icon="⇢" title="No Flows yet" description="Create a guided form or Copilot flow to make a repeatable task easier." />}
    </section>
  </div>;
}

function AgentsPage({ items, knowledge, onChanged }) {
  const [form, setForm] = useState({ name: "", description: "", instructions: "", knowledgeBaseId: "" });
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [chatError, setChatError] = useState("");
  const [editingId, setEditingId] = useState("");
  const selected = items.find((item) => item._id === selectedId) || items[0];

  async function createAgent(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const { item } = await api(editingId ? `/api/agents/${editingId}` : "/api/agents", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify({ ...form, knowledgeBaseId: form.knowledgeBaseId || null })
      });
      setForm({ name: "", description: "", instructions: "", knowledgeBaseId: "" });
      setEditingId(""); setSelectedId(item._id); setMessages([]); onChanged();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  function editAgent(item) {
    setEditingId(item._id);
    setForm({
      name: item.name, description: item.description || "", instructions: item.instructions,
      knowledgeBaseId: item.knowledgeBase?._id || item.knowledgeBase || ""
    });
    setSelectedId(item._id);
    setError("");
  }
  function cancelEdit() {
    setEditingId("");
    setForm({ name: "", description: "", instructions: "", knowledgeBaseId: "" });
  }
  async function sendMessage(event) {
    event.preventDefault(); if (!selected || !draft.trim()) return;
    const nextMessages = [...messages, { role: "user", content: draft.trim() }];
    setMessages(nextMessages); setDraft(""); setBusy(true); setChatError("");
    try {
      const result = await api(`/api/agents/${selected._id}/chat`, { method: "POST", body: JSON.stringify({ messages: nextMessages }) });
      setMessages([...nextMessages, { role: "assistant", content: result.reply }]);
      onChanged();
    } catch (err) {
      setMessages(messages);
      setDraft(nextMessages[nextMessages.length - 1].content);
      setChatError(err.message);
    } finally { setBusy(false); }
  }
  async function deleteAgent(id) {
    if (!window.confirm("Delete this Agent?")) return;
    try { await api(`/api/agents/${id}`, { method: "DELETE" }); setSelectedId(""); setMessages([]); onChanged(); } catch (err) { setError(err.message); }
  }

  return <div className="page-content">
    <PageHeading eyebrow="CONVERSATIONAL HELPERS" title="Agents" description="Create focused assistants with clear instructions and optional knowledge." action={<span className="count-pill">{items.length} agents</span>} />
    {error && <Notice kind="error">{error}</Notice>}
    <div className="two-column">
      <section className="panel form-panel"><div className="section-title"><div><p className="eyebrow">AGENT SETUP</p><h2>{editingId ? "Edit Agent" : "Create an Agent"}</h2></div>{editingId && <button className="text-button" type="button" onClick={cancelEdit}>Cancel</button>}</div>
        <form className="stack-form" onSubmit={createAgent}>
          <Field label="Agent name"><input required maxLength="100" placeholder="Research assistant" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Short description"><input maxLength="500" placeholder="What should this Agent help with?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Instructions" hint="Explain the role, tone, boundaries, and expected output."><textarea required rows="6" maxLength="8000" placeholder="You are a thoughtful research assistant. Ask clarifying questions when needed…" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></Field>
          <Field label="Knowledgebase (optional)"><select value={form.knowledgeBaseId} onChange={(e) => setForm({ ...form, knowledgeBaseId: e.target.value })}><option value="">No knowledgebase</option>{knowledge.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></Field>
          <button className="button primary" disabled={busy}>{editingId ? "Save changes" : "Save Agent"}</button>
        </form>
      </section>
      <section className="panel chat-panel"><div className="section-title"><div><p className="eyebrow">LIVE PLAYGROUND</p><h2>Chat with an Agent</h2></div></div>
        {selected ? <>
          <Field label="Choose an Agent"><select value={selected._id} onChange={(e) => { setSelectedId(e.target.value); setMessages([]); }} >{items.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></Field>
          <div className="chat-messages">
            {messages.length === 0 && <div className="chat-empty"><span>✳</span><b>{selected.name}</b><p>{selected.description || "Ask a question to test this Agent."}</p></div>}
            {messages.map((message, index) => <div className={`chat-message ${message.role}`} key={`${index}-${message.role}`}><span>{message.content}</span></div>)}
            {busy && <div className="chat-typing">Thinking…</div>}
          </div>
          {chatError && <Notice kind="error">{chatError}</Notice>}
          <form className="chat-compose" onSubmit={sendMessage}><textarea rows="2" maxLength="4000" placeholder="Ask something…" value={draft} onChange={(e) => setDraft(e.target.value)} /><button className="button primary" disabled={busy || !draft.trim()}>Send ↗</button></form>
        </> : <EmptyState icon="✳" title="Create an Agent to test it" description="Give it a name, instructions, and optionally a knowledgebase." />}
      </section>
    </div>
    <section className="section-block"><div className="section-title"><div><p className="eyebrow">YOUR ASSISTANTS</p><h2>Saved Agents</h2></div></div>
      {items.length ? <div className="card-grid">{items.map((item) => <article className="asset-card" key={item._id}>
        <div className="asset-card-top"><span className="asset-icon sand">✳</span><button className="icon-button danger-text" onClick={() => deleteAgent(item._id)} aria-label={`Delete ${item.name}`}>×</button></div>
        <h3>{item.name}</h3><p>{item.description || "No description yet."}</p>
        <div className="tag-row">{item.knowledgeBase && <span className="tag">{item.knowledgeBase.name}</span>}<span className="tag">AI assistant</span></div>
        <div className="card-actions"><button className="text-button card-link" onClick={() => editAgent(item)}>Edit</button><button className="text-button card-link" onClick={() => { setSelectedId(item._id); setMessages([]); }}>Open playground →</button></div>
      </article>)}</div> : <EmptyState icon="✳" title="No Agents yet" description="Create an assistant that can answer in a consistent, focused way." />}
    </section>
  </div>;
}

function SuitesPage({ items, flows, agents, onChanged, onViewSales }) {
  const emptyForm = () => ({
    name: "", description: "", brandColor: "#345f55", flowIds: [], agentIds: [],
    saleMode: "one_time", price: "10.00", currency: "usd", billingInterval: "month"
  });
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [connectStatus, setConnectStatus] = useState(null);
  const [connectError, setConnectError] = useState("");
  const [connectBusy, setConnectBusy] = useState(false);
  const [dashboardBusy, setDashboardBusy] = useState(false);
  const [copiedSuiteId, setCopiedSuiteId] = useState("");
  useEffect(() => {
    api("/api/billing/connect/status").then(setConnectStatus).catch((err) => setConnectError(err.message));
  }, []);

  async function saveSuite(event) {
    event.preventDefault(); setBusy(true); setError("");
    const payload = {
      ...form,
      priceAmount: form.saleMode === "free" ? 0 : Math.round(Number(form.price) * 100)
    };
    delete payload.price;
    try {
      await api(editingId ? `/api/suites/${editingId}` : "/api/suites", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(payload)
      });
      setForm(emptyForm()); setEditingId(""); onChanged();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  function editSuite(item) {
    setEditingId(item._id);
    setForm({
      name: item.name, description: item.description || "", brandColor: item.brandColor || "#345f55",
      flowIds: item.flows.map((flow) => flow._id), agentIds: item.agents.map((agent) => agent._id),
      saleMode: item.saleMode || "free", price: ((item.priceAmount || 0) / 100).toFixed(2),
      currency: item.currency || "usd", billingInterval: item.billingInterval || "month"
    });
    setError("");
  }
  async function connectSeller() {
    setConnectBusy(true); setConnectError("");
    try {
      const { url } = await api("/api/billing/connect/onboarding", { method: "POST" });
      window.location.assign(url);
    } catch (err) { setConnectError(err.message); setConnectBusy(false); }
  }
  async function openPayouts() {
    setDashboardBusy(true); setConnectError("");
    try {
      const { url } = await api("/api/billing/connect/dashboard", { method: "POST" });
      window.location.assign(url);
    } catch (err) { setConnectError(err.message); setDashboardBusy(false); }
  }
  async function togglePublished(item) {
    try { await api(`/api/suites/${item._id}`, { method: "PATCH", body: JSON.stringify({ published: !item.published }) }); onChanged(); } catch (err) { setError(err.message); }
  }
  async function copySuiteLink(item) {
    setError("");
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable. Copy the Suite URL shown here instead.");
      await navigator.clipboard.writeText(`${window.location.origin}/suite/${item.slug}`);
      setCopiedSuiteId(item._id);
    } catch (err) {
      setError(err.message);
    }
  }
  async function deleteSuite(id) {
    if (!window.confirm("Delete this Suite?")) return;
    try { await api(`/api/suites/${id}`, { method: "DELETE" }); onChanged(); } catch (err) { setError(err.message); }
  }
  function toggleList(key, id) {
    setForm((value) => ({ ...value, [key]: value[key].includes(id) ? value[key].filter((item) => item !== id) : [...value[key], id] }));
  }

  return <div className="page-content">
    <PageHeading eyebrow="YOUR TOOL MARKETPLACE" title="Suites" description="Bundle SmartForms and Copilots into one shareable tool, then offer free, one-time, or subscription access." action={<span className="count-pill">{items.length} suites</span>} />
    {error && <Notice kind="error">{error}</Notice>}
    <section className="panel payout-panel">
      <div><p className="eyebrow">CREATOR PAYOUTS</p><h2>{connectStatus?.connected ? "Stripe payouts are connected" : "Connect Stripe to sell your tools"}</h2><p className="muted">Sellers receive payouts through Stripe Connect. Morrow retains the configured {connectStatus?.feePercent ?? 10}% platform fee; Stripe processing fees and disputes affect the platform balance.</p></div>
      {!connectStatus?.configured
        ? <span className="tag">Add Stripe keys to server/.env</span>
        : <div className="payout-actions">{connectStatus?.connected && <button className="button subtle" disabled={dashboardBusy} onClick={openPayouts}>{dashboardBusy ? "Opening…" : "View payouts ↗"}</button>}<button className={`button ${connectStatus?.connected ? "subtle" : "primary"}`} disabled={connectBusy || connectStatus?.connected} onClick={connectSeller}>{connectBusy ? "Opening Stripe…" : connectStatus?.connected ? "Connected" : "Set up payouts ↗"}</button></div>}
      {connectError && <Notice kind="error">{connectError}</Notice>}
    </section>
    <div className="two-column suite-columns">
      <section className="panel form-panel"><div className="section-title"><div><p className="eyebrow">PACKAGE YOUR TOOLS</p><h2>{editingId ? "Edit Suite" : "Create a Suite"}</h2></div>{editingId && <button className="text-button" type="button" onClick={() => { setEditingId(""); setForm(emptyForm()); }}>Cancel</button>}</div>
        <form className="stack-form" onSubmit={saveSuite}>
          <Field label="Tool name"><input required maxLength="100" placeholder="Client resource hub" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Description"><input maxLength="500" placeholder="A short introduction for visitors" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Brand color"><div className="color-control"><input type="color" value={form.brandColor} onChange={(e) => setForm({ ...form, brandColor: e.target.value })} /><code>{form.brandColor}</code></div></Field>
          <fieldset className="asset-picker"><legend>Include SmartForms and Copilots</legend>{flows.length ? flows.map((item) => <label key={item._id}><input type="checkbox" checked={form.flowIds.includes(item._id)} onChange={() => toggleList("flowIds", item._id)} /> {item.name} <span className="tag">{item.mode === "copilot" ? "Copilot" : "SmartForm"}</span></label>) : <small>Create Flows before adding them to a Suite.</small>}</fieldset>
          <fieldset className="asset-picker"><legend>Include Agents (optional)</legend>{agents.length ? agents.map((item) => <label key={item._id}><input type="checkbox" checked={form.agentIds.includes(item._id)} onChange={() => toggleList("agentIds", item._id)} /> {item.name}</label>) : <small>Create Agents before adding them to a Suite.</small>}</fieldset>
          <Field label="How will people access this tool?"><select value={form.saleMode} onChange={(e) => setForm((current) => ({ ...current, saleMode: e.target.value, price: e.target.value !== "free" && Number(current.price) < 0.5 ? "10.00" : current.price }))}><option value="free">Free access (any signed-in user)</option><option value="one_time">One-time purchase</option><option value="subscription">Recurring subscription</option></select></Field>
          {form.saleMode !== "free" && <>
            <div className="price-fields">
              <Field label="Price"><input type="number" required min="0.50" max="1000000" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
              <Field label="Currency"><select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}><option value="usd">USD</option><option value="inr">INR</option><option value="eur">EUR</option><option value="gbp">GBP</option></select></Field>
            </div>
            {form.saleMode === "subscription" && <Field label="Renewal"><select value={form.billingInterval} onChange={(e) => setForm({ ...form, billingInterval: e.target.value })}><option value="month">Monthly</option><option value="year">Yearly</option></select></Field>}
          </>}
          <button className="button primary" disabled={busy || (!form.flowIds.length && !form.agentIds.length)}>{busy ? "Saving…" : editingId ? "Save Suite" : "Create Suite"}</button>
        </form>
      </section>
      <section className="panel suite-list-panel"><div className="section-title"><div><p className="eyebrow">PUBLISHED EXPERIENCES</p><h2>Your Suites</h2></div></div>
        {items.length ? <div className="suite-list">{items.map((item) => <article className="suite-row" key={item._id}>
          <span className="suite-swatch" style={{ backgroundColor: item.brandColor }}>✦</span>
          <div className="suite-info"><b>{item.name}</b><small>{item.flows.length} Flows · {item.agents.length} Agents · {item.saleMode === "free" ? "Free" : formatMoney(item.priceAmount, item.currency)}{item.saleMode === "subscription" ? ` / ${item.billingInterval}` : ""}</small><div className="suite-share"><Link className="suite-url" to={`/suite/${item.slug}`} target="_blank" rel="noreferrer">{window.location.origin}/suite/{item.slug}</Link><button className="text-button" disabled={!item.published} onClick={() => copySuiteLink(item)}>{copiedSuiteId === item._id ? "Copied" : "Copy link"}</button></div>{!item.published && <small>Publish this Suite before sharing it with buyers.</small>}</div>
          <div className="suite-actions"><button className="text-button" onClick={() => onViewSales(item._id)}>Buyers & logs</button><button className={`publish-toggle ${item.published ? "is-published" : ""}`} onClick={() => togglePublished(item)}>{item.published ? "Published" : "Draft"}</button><button className="text-button" onClick={() => editSuite(item)}>Edit</button><button className="icon-button danger-text" onClick={() => deleteSuite(item._id)} aria-label={`Delete ${item.name}`}>×</button></div>
        </article>)}</div> : <EmptyState icon="▦" title="No Suites yet" description="Combine Flows and Agents in a branded portal and share its preview link." />}
        <Notice>Free Suites are usable by any signed-in user. Choose one-time or subscription pricing to require a purchase; the public link shows a preview, while paid tool execution stays locked for non-buyers. Buyers create an account, complete Stripe Checkout, then use included tools on the Suite page.</Notice>
      </section>
    </div>
  </div>;
}

function formatMoney(amount, currency = "usd") {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: currency.toUpperCase() }).format((amount || 0) / 100);
}

function PurchasesPage() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  useEffect(() => { api("/api/billing/purchases").then((result) => setItems(result.items)).catch((err) => setError(err.message)); }, []);

  async function manageSubscription(item) {
    setBusyId(item._id); setError("");
    try {
      const { url } = await api(`/api/billing/purchases/${item._id}/portal`, { method: "POST" });
      window.location.assign(url);
    } catch (err) { setError(err.message); setBusyId(""); }
  }

  return <div className="page-content">
    <PageHeading eyebrow="YOUR CUSTOMER LIBRARY" title="My purchases" description="Open tools you have purchased and manage recurring subscriptions." action={<span className="count-pill">{items.length} purchases</span>} />
    {error && <Notice kind="error">{error}</Notice>}
    {items.length ? <div className="card-grid">{items.map((item) => <article className="asset-card" key={item._id}>
      <div className="asset-card-top"><span className="asset-icon sage">◈</span><span className="tag">{item.status}</span></div>
      <h3>{item.suite?.name || "Suite unavailable"}</h3>
      <p>{item.suite?.description || "Your purchased AI tool collection."}</p>
      <div className="tag-row"><span className="tag">{item.saleMode === "subscription" ? item.cancelAtPeriodEnd ? "Cancels at renewal" : "Subscription" : "One-time purchase"}</span>{item.currentPeriodEnd && <span className="tag">Access until {new Date(item.currentPeriodEnd).toLocaleDateString()}</span>}</div>
      <div className="card-actions">{item.suite?.slug && <Link className="text-button card-link" to={`/suite/${item.suite.slug}`}>Open Suite →</Link>}{item.saleMode === "subscription" && <button className="text-button card-link" disabled={busyId === item._id} onClick={() => manageSubscription(item)}>Manage plan</button>}</div>
    </article>)}</div> : <EmptyState icon="◈" title="No purchases yet" description="When you buy or subscribe to a Suite, it will appear here." />}
  </div>;
}

function SalesPage({ suiteId }) {
  const [items, setItems] = useState([]);
  const [logs, setLogs] = useState([]);
  const [selectedSale, setSelectedSale] = useState(null);
  const [error, setError] = useState("");
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    setLoading(true);
    api("/api/billing/sales").then((result) => {
      if (active) setItems(result.items);
    }).catch((err) => {
      if (active) setError(err.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  const visibleItems = suiteId ? items.filter((item) => item.suite?._id === suiteId) : items;

  async function showLogs(item) {
    if (!item.suite?._id || !item.buyer?._id) return;
    setSelectedSale(item);
    setLogs([]);
    setError("");
    setLoadingLogs(true);
    try {
      const result = await api(`/api/billing/sales/${item.suite._id}/buyers/${item.buyer._id}/logs`);
      setLogs(result.items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingLogs(false);
    }
  }

  return <div className="page-content">
    <PageHeading eyebrow="CREATOR DASHBOARD" title={suiteId ? "Suite buyers & logs" : "Buyers & logs"} description="See who bought your Suite and review each buyer's tool inputs and generated responses." action={<div className="sales-actions"><span className="count-pill">{visibleItems.length} purchases</span><button className="button subtle" onClick={() => setRevision((value) => value + 1)}>Refresh</button></div>} />
    {error && <Notice kind="error">{error}</Notice>}
    <Notice>Customers' submitted form answers, prompts, and AI responses are available to you as the Suite creator. Use this information only to provide and support your tool.</Notice>
    <section className="panel table-panel">
      {loading ? <p className="muted small-copy">Loading buyer records…</p> : visibleItems.length ? <div className="table-scroll"><table><thead><tr><th>Customer</th><th>Suite</th><th>Plan</th><th>Status</th><th>Purchased</th><th>Activity</th></tr></thead><tbody>{visibleItems.map((item) => <tr key={item._id}>
        <td><b>{item.buyer?.name || "Account unavailable"}</b><small className="table-sub">{item.buyer?.email || ""}</small></td>
        <td>{item.suite?.name || "Suite unavailable"}</td>
        <td>{item.saleMode === "subscription" ? "Subscription" : "One-time"}</td>
        <td><span className="tag">{item.status}</span></td>
        <td>{new Date(item.createdAt).toLocaleDateString()}</td>
        <td><button className="text-button" disabled={!item.suite?._id || !item.buyer?._id} onClick={() => showLogs(item)}>View logs</button></td>
      </tr>)}</tbody></table></div> : <EmptyState icon="◈" title="No purchases yet" description={suiteId ? "No completed purchases have been recorded for this Suite yet." : "Completed purchases of your Suites will appear here."} />}
    </section>
    {selectedSale && <section className="panel table-panel seller-logs">
      <div className="section-title"><div><p className="eyebrow">CUSTOMER ACTIVITY</p><h2>{selectedSale.buyer?.name || "Customer"} · {selectedSale.suite?.name || "Suite"}</h2></div><button className="text-button" onClick={() => setSelectedSale(null)}>Close</button></div>
      {loadingLogs ? <p className="muted small-copy">Loading activity…</p> : logs.length ? logs.map((log) => <details className="seller-log" key={log._id}>
        <summary><b>{log.assetName}</b><span>{new Date(log.createdAt).toLocaleString()}</span></summary>
        <p className="eyebrow">CUSTOMER INPUT</p><pre>{log.input}</pre>
        <p className="eyebrow">AI RESPONSE</p><pre>{log.output}</pre>
      </details>) : <EmptyState icon="◷" title="No activity yet" description="Runs from this customer in this Suite will appear here." />}
    </section>}
  </div>;
}

function UsagePage({ items }) {
  return <div className="page-content">
    <PageHeading eyebrow="OBSERVABILITY" title="Usage & runs" description="Review recent Flow generations and Agent responses." action={<span className="count-pill">Latest {items.length}</span>} />
    <section className="panel table-panel"><div className="section-title"><div><p className="eyebrow">RUN HISTORY</p><h2>Recent AI activity</h2></div></div>
      {items.length ? <div className="table-scroll"><table><thead><tr><th>Tool</th><th>Type</th><th>When</th><th>Tokens</th><th>Status</th></tr></thead><tbody>{items.map((item) => <tr key={item._id}>
        <td><b>{item.assetName}</b></td><td><span className="tag">{item.assetType}</span></td><td>{new Date(item.createdAt).toLocaleString()}</td><td>{(item.promptTokens || 0) + (item.completionTokens || 0)}</td><td><span className="success-status">Success</span></td>
      </tr>)}</tbody></table></div> : <EmptyState icon="◷" title="No runs yet" description="When you run a Flow or chat with an Agent, the history will show up here." />}
      <p className="small-copy muted">Run outputs from your workspace and purchased Suites are stored under your account. Provider token usage appears when returned by the AI service.</p>
    </section>
  </div>;
}

class AdminErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error("Admin console rendering failed:", error);
  }

  render() {
    if (this.state.error) {
      return <div className="page-content">
        <PageHeading eyebrow="PLATFORM CONTROL" title="Admin console" description="The admin view encountered a rendering error." />
        <Notice kind="error">Admin console error: {this.state.error.message || "Unknown rendering error."}</Notice>
        <button className="button subtle" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>;
    }
    return this.props.children;
  }
}

function AdminUserDetails({ item, loading, error }) {
  if (loading) return <p className="small-copy muted">Loading account details…</p>;
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!item) return null;

  return <div className="admin-user-details">
    <div className="section-title">
      <div><p className="eyebrow">ACCOUNT DETAILS</p><h3>{item.user.name}</h3><p className="small-copy muted">{item.user.email} · Joined {new Date(item.user.createdAt).toLocaleDateString()}</p></div>
      <div className="tag-row"><span className="tag">{item.user.role}</span><span className="tag">{item.user.status}</span><span className="tag">{item.billing.subscriptionStatus} plan</span></div>
    </div>
    <div className="admin-user-detail-grid">
      <article><small>Knowledge bases</small><b>{item.assets.knowledgeBases}</b></article>
      <article><small>Flows</small><b>{item.assets.flows}</b></article>
      <article><small>Agents</small><b>{item.assets.agents}</b></article>
      <article><small>Suites</small><b>{item.assets.suites}</b></article>
      <article><small>Free tokens remaining</small><b>{item.billing.freeTokensRemaining.toLocaleString()}</b></article>
      <article><small>Included tokens remaining</small><b>{item.billing.includedTokensRemaining.toLocaleString()}</b></article>
      <article><small>Top-up tokens remaining</small><b>{item.billing.topUpTokensRemaining.toLocaleString()}</b></article>
      <article><small>Subscription period ends</small><b>{item.billing.currentPeriodEnd ? new Date(item.billing.currentPeriodEnd).toLocaleDateString() : "—"}</b></article>
    </div>
    <div className="section-block">
      <h4>Recent AI runs</h4>
      {item.recentRuns.length ? <div className="table-scroll"><table><thead><tr><th>Tool</th><th>Type</th><th>Tokens</th><th>Status</th><th>When</th></tr></thead><tbody>{item.recentRuns.map((run) => <tr key={run._id}>
        <td><b>{run.assetName}</b></td><td>{run.assetType}</td><td>{run.tokens.toLocaleString()}</td><td><span className="tag">{run.status}</span></td><td>{new Date(run.createdAt).toLocaleString()}</td>
      </tr>)}</tbody></table></div> : <p className="small-copy muted">No AI runs recorded for this account.</p>}
    </div>
    <div className="section-block">
      <h4>Recent Suite purchases and sales</h4>
      {item.recentPurchases.length ? <div className="table-scroll"><table><thead><tr><th>Role</th><th>Suite</th><th>Type</th><th>Status</th><th>When</th></tr></thead><tbody>{item.recentPurchases.map((purchase) => <tr key={purchase._id}>
        <td>{purchase.role}</td><td><b>{purchase.suiteName}</b></td><td>{purchase.saleMode === "subscription" ? "Subscription" : "One-time"}</td><td><span className="tag">{purchase.status}</span></td><td>{new Date(purchase.createdAt).toLocaleDateString()}</td>
      </tr>)}</tbody></table></div> : <p className="small-copy muted">No Suite purchases or sales recorded for this account.</p>}
    </div>
  </div>;
}

function AdminPage() {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [revision, setRevision] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [userDetails, setUserDetails] = useState(null);
  const [detailsError, setDetailsError] = useState("");
  const [detailsLoading, setDetailsLoading] = useState(false);
  useEffect(() => {
    Promise.all([api("/api/admin/overview"), api("/api/admin/users")])
      .then(([stats, userList]) => { setOverview(stats); setUsers(userList.items); })
      .catch((err) => setError(err.message));
  }, [revision]);
  useEffect(() => {
    if (!selectedUserId) {
      setUserDetails(null);
      setDetailsError("");
      setDetailsLoading(false);
      return undefined;
    }
    let cancelled = false;
    setUserDetails(null);
    setDetailsError("");
    setDetailsLoading(true);
    api(`/api/admin/users/${selectedUserId}`)
      .then(({ item }) => { if (!cancelled) setUserDetails(item); })
      .catch((err) => { if (!cancelled) setDetailsError(err.message); })
      .finally(() => { if (!cancelled) setDetailsLoading(false); });
    return () => { cancelled = true; };
  }, [selectedUserId]);
  const summary = overview?.counts;
  const configuration = overview?.configuration;
  const refresh = () => { setError(""); setRevision((value) => value + 1); };
  const billingStatuses = ["active", "trialing", "past_due", "incomplete", "canceled", "unpaid", "inactive"];
  const purchaseStatuses = ["active", "pending", "past_due", "canceled", "expired", "failed", "refunded"];
  const statusCount = (items, status) => items?.[status] || 0;
  async function updateUser(user, patch) {
    setBusyId(user._id); setError("");
    try {
      const { item: updatedUser } = await api(`/api/admin/users/${user._id}`, { method: "PATCH", body: JSON.stringify({ role: patch.role || user.role, status: patch.status || user.status }) });
      setUserDetails((current) => current?.user.id === user._id ? { ...current, user: { ...current.user, ...updatedUser } } : current);
      setRevision((value) => value + 1);
    } catch (err) { setError(err.message); } finally { setBusyId(""); }
  }
  return <div className="page-content">
    <PageHeading eyebrow="PLATFORM CONTROL" title="Admin console" description="Platform activity, feature configuration, billing, and account management." action={<button className="button subtle" onClick={refresh}>Refresh overview</button>} />
    {error && <Notice kind="error">{error}</Notice>}
    <section className="stats admin-stats">
      <StatCard label="Accounts" value={summary?.users} note={`${summary?.activeUsers ?? "—"} active · ${summary?.suspendedUsers ?? "—"} suspended`} icon="♧" />
      <StatCard label="AI assets" value={summary ? summary.knowledgeBases + summary.flows + summary.agents + summary.suites : "—"} note={`${summary?.publishedSuites ?? "—"} published · ${summary?.paidSuites ?? "—"} paid Suites`} icon="✳" />
      <StatCard label="AI runs" value={summary?.runs} note="Recorded generations" icon="◷" />
      <StatCard label="Purchases" value={summary?.purchases} note={`${summary?.uniqueBuyers ?? "—"} buyers · ${summary?.uniqueSellers ?? "—"} sellers`} icon="＋" />
    </section>
    <section className="panel table-panel section-block">
      <div className="section-title"><div><p className="eyebrow">PLATFORM CONFIGURATION</p><h2>Feature readiness</h2></div></div>
      {!configuration ? <p className="small-copy muted">Loading configuration…</p> : <>
        <div className="card-grid">
          <article className="asset-card"><div className="asset-card-top"><b>AI provider</b><span className="tag">{configuration.ai.sharedKeyConfigured ? "Ready" : "Not configured"}</span></div><p>Shared-key fallback for free usage and subscribed Suite runs.</p><div className="card-meta"><span>{configuration.ai.model}</span><span>{configuration.ai.providerBaseUrl}</span></div></article>
          <article className="asset-card"><div className="asset-card-top"><b>Personal key encryption</b><span className="tag">{configuration.ai.personalKeyEncryptionConfigured ? "Ready" : "Not configured"}</span></div><p>Creator OpenAI keys are encrypted before storage.</p><div className="card-meta"><span>Encryption secret is never displayed</span></div></article>
          <article className="asset-card"><div className="asset-card-top"><b>Stripe payments</b><span className="tag">{configuration.stripe.secretKeyConfigured ? "Ready" : "Not configured"}</span></div><p>Platform billing and Suite Checkout.</p><div className="card-meta"><span>Webhook {configuration.stripe.webhookConfigured ? "configured" : "missing"}</span><span>Connect {configuration.stripe.connectCountry}</span></div></article>
          <article className="asset-card"><div className="asset-card-top"><b>Morrow plan</b><span className="tag">Monthly</span></div><p>Platform subscription pricing and shared-key allowance.</p><div className="card-meta"><span>{formatMoney(configuration.plans.monthlyPriceCents)} · {configuration.plans.monthlyIncludedTokens.toLocaleString()} tokens</span></div></article>
          <article className="asset-card"><div className="asset-card-top"><b>AI top-ups</b><span className="tag">Stripe billing</span></div><p>Extra shared-key usage for subscribed accounts.</p><div className="card-meta"><span>{formatMoney(configuration.plans.topUpPriceCents)} · {configuration.plans.topUpTokens.toLocaleString()} tokens</span></div></article>
          <article className="asset-card"><div className="asset-card-top"><b>Free tier</b><span className="tag">{configuration.plans.freeAssetLimit} assets</span></div><p>Monthly shared-key allowance and workspace creation cap.</p><div className="card-meta"><span>{configuration.plans.freeMonthlyTokens.toLocaleString()} tokens/month</span></div></article>
        </div>
        <p className="small-copy muted">Stripe platform fee setting: {configuration.stripe.platformFeePercent ?? "—"}%. This dashboard does not display API keys or encryption secrets.</p>
      </>}
    </section>
    <section className="panel table-panel section-block">
      <div className="section-title"><div><p className="eyebrow">BILLING & USAGE</p><h2>Account balances and statuses</h2></div></div>
      <div className="two-column">
        <div className="table-scroll"><table><thead><tr><th>Morrow subscription</th><th>Accounts</th></tr></thead><tbody>{billingStatuses.map((status) => <tr key={status}><td><span className="tag">{status}</span></td><td>{overview?.billing.subscriptionsByStatus?.[status]?.accounts || 0}</td></tr>)}</tbody></table></div>
        <div className="table-scroll"><table><thead><tr><th>Suite purchase</th><th>Records</th></tr></thead><tbody>{purchaseStatuses.map((status) => <tr key={status}><td><span className="tag">{status}</span></td><td>{statusCount(overview?.billing.purchasesByStatus, status)}</td></tr>)}</tbody></table></div>
      </div>
      <div className="stats section-block">
        <StatCard label="Free tokens remaining" value={overview?.billing.tokenBalances.freeTokensRemaining?.toLocaleString()} note="Across free accounts" icon="✦" />
        <StatCard label="Morrow tokens remaining" value={overview?.billing.tokenBalances.includedTokensRemaining?.toLocaleString()} note="Included plan balances" icon="✦" />
        <StatCard label="Top-up tokens remaining" value={overview?.billing.tokenBalances.topUpTokensRemaining?.toLocaleString()} note="Purchased shared-key balance" icon="＋" />
      </div>
      <p className="small-copy muted">Purchase records do not store historical transaction amounts, so this overview reports purchase counts and statuses rather than estimated sales revenue.</p>
    </section>
    <section className="panel table-panel section-block">
      <div className="section-title"><div><p className="eyebrow">ACTIVITY</p><h2>AI runs · last 7 days (UTC)</h2></div></div>
      {overview?.activity.lastSevenDays.length ? <div className="table-scroll"><table><thead><tr><th>Date</th><th>Runs</th><th>Prompt tokens</th><th>Completion tokens</th><th>Total tokens</th></tr></thead><tbody>{overview.activity.lastSevenDays.map((day) => <tr key={day._id}><td>{day._id}</td><td>{day.runs}</td><td>{day.promptTokens.toLocaleString()}</td><td>{day.completionTokens.toLocaleString()}</td><td>{(day.promptTokens + day.completionTokens).toLocaleString()}</td></tr>)}</tbody></table></div> : <EmptyState icon="◷" title="No recent runs" description="AI run activity will appear here once tools are used." />}
    </section>
    <section className="panel table-panel section-block">
      <div className="section-title"><div><p className="eyebrow">LATEST EVENTS</p><h2>Recent AI runs</h2></div><span className="count-pill">Latest {overview?.activity.recentRuns.length || 0}</span></div>
      {overview?.activity.recentRuns.length ? <div className="table-scroll"><table><thead><tr><th>Account</th><th>Tool</th><th>Suite</th><th>Type</th><th>Tokens</th><th>When</th></tr></thead><tbody>{overview.activity.recentRuns.map((run) => <tr key={run._id}><td>{run.owner?.name || "Deleted account"}<small className="table-sub">{run.owner?.email}</small></td><td><b>{run.assetName}</b></td><td>{run.suite?.name || "Workspace"}</td><td>{run.assetType}</td><td>{run.tokens.toLocaleString()}</td><td>{new Date(run.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div> : <EmptyState icon="◷" title="No runs yet" description="Recorded generations will appear here." />}
    </section>
    <section className="panel table-panel section-block">
      <div className="section-title"><div><p className="eyebrow">MARKETPLACE</p><h2>Recent Suite purchases</h2></div><span className="count-pill">Latest {overview?.recentPurchases.length || 0}</span></div>
      {overview?.recentPurchases.length ? <div className="table-scroll"><table><thead><tr><th>Buyer</th><th>Suite</th><th>Seller</th><th>Type</th><th>Status</th><th>When</th></tr></thead><tbody>{overview.recentPurchases.map((purchase) => <tr key={purchase._id}><td>{purchase.buyer?.name || "Deleted account"}<small className="table-sub">{purchase.buyer?.email}</small></td><td><b>{purchase.suite?.name || "Deleted Suite"}</b></td><td>{purchase.seller?.name || "Deleted account"}</td><td>{purchase.saleMode === "subscription" ? "Subscription" : "One-time"}</td><td><span className="tag">{purchase.status}</span></td><td>{new Date(purchase.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div> : <EmptyState icon="＋" title="No purchases yet" description="Suite Checkout records will appear here." />}
    </section>
    <section className="panel table-panel admin-users"><div className="section-title"><div><p className="eyebrow">ACCOUNT MANAGEMENT</p><h2>Users</h2></div><span className="count-pill">Latest {users.length}</span></div>
      {users.length ? <div className="table-scroll"><table><thead><tr><th>Account</th><th>Role</th><th>Status</th><th>Joined</th></tr></thead><tbody>{users.map((item) => <Fragment key={item._id}><tr>
        <td><button className="table-user-button" type="button" aria-expanded={selectedUserId === item._id} aria-controls={`user-details-${item._id}`} onClick={() => setSelectedUserId((current) => current === item._id ? "" : item._id)}><b>{item.name}</b><small className="table-sub">{item.email}</small></button></td>
        <td><select className="table-select" aria-label={`Role for ${item.email}`} value={item.role} disabled={busyId === item._id} onChange={(e) => updateUser(item, { role: e.target.value })}><option value="user">User</option><option value="admin">Admin</option></select></td>
        <td><select className="table-select" aria-label={`Status for ${item.email}`} value={item.status} disabled={busyId === item._id} onChange={(e) => updateUser(item, { status: e.target.value })}><option value="active">Active</option><option value="suspended">Suspended</option></select></td>
        <td>{new Date(item.createdAt).toLocaleDateString()}</td>
      </tr>{selectedUserId === item._id && <tr className="admin-user-detail-row"><td colSpan="4"><div id={`user-details-${item._id}`}><AdminUserDetails item={userDetails?.user.id === item._id ? userDetails : null} loading={detailsLoading} error={detailsError} /></div></td></tr>}</Fragment>)}</tbody></table></div> : <EmptyState icon="♧" title="No accounts yet" description="New registered accounts will appear here." />}
      <p className="small-copy muted">Set ADMIN_EMAIL in server/.env before registering the first administrator. Never expose this console publicly without production security review.</p>
    </section>
  </div>;
}

function PublicToolRunner({ suite, tool, sellerDataConsent }) {
  const [values, setValues] = useState({});
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isAgent = tool.kind === "agent";
  const isCopilot = isAgent || tool.mode === "copilot";

  async function sendMessage(text) {
    if (!text.trim()) return;
    const previous = messages;
    const next = [...previous, { role: "user", content: text.trim() }];
    setMessages(next); setDraft(""); setError(""); setBusy(true);
    try {
      const path = isAgent
        ? `/api/public/suites/${encodeURIComponent(suite.slug)}/agents/${tool._id}/chat`
        : `/api/public/suites/${encodeURIComponent(suite.slug)}/flows/${tool._id}/run`;
      const result = await api(path, { method: "POST", body: JSON.stringify({ messages: next, sellerDataConsent }) });
      setMessages([...next, { role: "assistant", content: isAgent ? result.reply : result.output }]);
    } catch (err) {
      setMessages(previous); setDraft(text.trim()); setError(err.message);
    } finally { setBusy(false); }
  }

  async function runForm(event) {
    event.preventDefault(); setError(""); setBusy(true); setOutput("");
    try {
      const result = await api(`/api/public/suites/${encodeURIComponent(suite.slug)}/flows/${tool._id}/run`, {
        method: "POST", body: JSON.stringify({ values, sellerDataConsent })
      });
      setOutput(result.steps?.length > 1
        ? result.steps.map((step, index) => `${index + 1}. ${step.title}\n${step.output}`).join("\n\n")
        : result.output);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return <section className="panel public-tool">
    <div className="section-title"><div><p className="eyebrow">{isAgent ? "AGENT" : tool.mode === "copilot" ? "COPILOT" : "SMARTFORM"}</p><h2>{tool.name}</h2></div></div>
    <p className="muted">{tool.description || "Use this AI tool included with your Suite."}</p>
    {isCopilot ? <>
      {tool.conversationStarters?.length > 0 && !messages.length && <div className="starter-list">{tool.conversationStarters.map((starter) => <button key={starter} type="button" disabled={busy} onClick={() => sendMessage(starter)}>{starter} ↗</button>)}</div>}
      <div className="chat-messages public-tool-thread">
        {!messages.length && <div className="chat-empty"><span>{isAgent ? "✳" : "◉"}</span><b>{tool.name}</b><p>{tool.inputPlaceholder || "Start a conversation."}</p></div>}
        {messages.map((message, index) => <div className={`chat-message ${message.role}`} key={`${index}-${message.role}`}>{message.content}</div>)}
        {busy && <div className="chat-typing">Thinking…</div>}
      </div>
      <form className="chat-compose" onSubmit={(event) => { event.preventDefault(); sendMessage(draft); }}>
        <textarea rows="2" maxLength="4000" required placeholder={tool.inputPlaceholder || "Ask a question…"} value={draft} onChange={(event) => setDraft(event.target.value)} />
        <button className="button primary" disabled={busy || !draft.trim()}>{busy ? "Thinking…" : "Send ↗"}</button>
      </form>
    </> : <form className="stack-form public-form" onSubmit={runForm}>
      {(tool.fields || []).map((field) => <Field key={field.name} label={field.label}><input required={field.required} value={values[field.name] || ""} onChange={(event) => setValues({ ...values, [field.name]: event.target.value })} /></Field>)}
      <button className="button primary" disabled={busy}>{busy ? "Generating…" : "Run SmartForm ↗"}</button>
      {output && <div className="generated-output"><p className="eyebrow">RESULT</p><pre>{output}</pre></div>}
    </form>}
    {error && <Notice kind="error">{error}</Notice>}
  </section>;
}

function PublicSuite({ user }) {
  const { slug } = useParams();
  const location = useLocation();
  const [suite, setSuite] = useState(null);
  const [error, setError] = useState("");
  const [access, setAccess] = useState(null);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessMessage, setAccessMessage] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [activeTool, setActiveTool] = useState(null);
  const [sellerDataConsent, setSellerDataConsent] = useState(false);
  const checkoutState = new URLSearchParams(location.search).get("checkout");

  useEffect(() => {
    setSuite(null); setError(""); setActiveTool(null); setSellerDataConsent(false);
    api(`/api/public/suites/${encodeURIComponent(slug)}`)
      .then((result) => setSuite(result.suite))
      .catch((err) => setError(err.message));
  }, [slug]);

  useEffect(() => {
    if (!user || !suite) {
      setAccess(null);
      setAccessLoading(false);
      return undefined;
    }
    let active = true;
    const verify = async () => {
      setAccessLoading(true);
      setAccessMessage("");
      try {
        const tries = checkoutState === "success" ? 8 : 1;
        for (let attempt = 0; attempt < tries; attempt += 1) {
          if (suite.saleMode !== "free" && (attempt === 0 || checkoutState === "success")) {
            try {
              await api(`/api/billing/checkout/verify/${encodeURIComponent(slug)}`, { method: "POST" });
              if (active) setCheckoutError("");
            } catch (err) {
              if (!active) return;
              setCheckoutError(err.message);
            }
          }
          const result = await api(`/api/public/suites/${encodeURIComponent(slug)}/access`);
          if (!active) return;
          setAccess(result);
          if (result.hasAccess) {
            if (checkoutState === "success") setAccessMessage("Payment confirmed. Your Suite access is ready.");
            return;
          }
          if (attempt < tries - 1) await new Promise((resolve) => setTimeout(resolve, 2000));
        }
        if (checkoutState === "success") setAccessMessage("Payment received. Access is still being confirmed; refresh this page in a moment.");
      } catch (err) {
        if (active) setCheckoutError(err.message);
      } finally {
        if (active) setAccessLoading(false);
      }
    };
    verify();
    return () => { active = false; };
  }, [slug, user?.id, suite?._id, checkoutState]);

  async function buySuite() {
    setCheckoutBusy(true); setCheckoutError("");
    try {
      const { url } = await api(`/api/billing/checkout/${encodeURIComponent(slug)}`, { method: "POST" });
      window.location.assign(url);
    } catch (err) { setCheckoutError(err.message); setCheckoutBusy(false); }
  }

  const style = useMemo(() => suite ? { "--suite-accent": suite.brandColor } : {}, [suite]);
  const returnTo = encodeURIComponent(`${location.pathname}${location.search}`);
  const hasAccess = Boolean(user && access?.hasAccess);
  const canRunTools = hasAccess && (suite.saleMode === "free" || sellerDataConsent);
  const allTools = suite ? [
    ...suite.flows.map((flow) => ({ ...flow, kind: "flow" })),
    ...suite.agents.map((agent) => ({ ...agent, kind: "agent" }))
  ] : [];
  if (error) return <main className="public-suite"><div className="public-suite-card"><Link className="brand" to="/">{brandMark}</Link><Notice kind="error">{error}</Notice><Link className="button subtle" to={user ? "/workspace" : "/login"}>{user ? "Workspace" : "Sign in"}</Link></div></main>;
  if (!suite) return <div className="loading">Opening Suite preview…</div>;
  return <main className="public-suite" style={style}><header className="public-top"><Link className="brand" to="/">{brandMark}</Link>{user ? <Link className="button subtle" to="/workspace">My workspace</Link> : <Link className="button subtle" to={`/login?returnTo=${returnTo}`}>Sign in</Link>}</header>
    <section className="public-hero"><span className="public-mark">✦</span><p className="eyebrow">A CURATED AI TOOLKIT</p><h1>{suite.name}</h1><p>{suite.description || "A collection of focused AI tools."}</p><small className="muted">Created by {suite.sellerName}</small></section>
    <section className="public-assets">
      <section className="panel purchase-panel">
        <div><p className="eyebrow">{suite.saleMode === "free" ? "FREE ACCESS" : suite.saleMode === "subscription" ? "SUBSCRIPTION" : "ONE-TIME PURCHASE"}</p><h2>{suite.saleMode === "free" ? "Explore this tool" : `${formatMoney(suite.priceAmount, suite.currency)}${suite.saleMode === "subscription" ? ` / ${suite.billingInterval}` : ""}`}</h2><p className="muted">{suite.saleMode === "free" ? "Create an account to use the included tools." : suite.saleMode === "subscription" ? "Recurring access. Manage or cancel your plan from Stripe." : "One payment unlocks the included tools for your account."}</p></div>
        {!user
          ? <div className="purchase-actions"><Link className="button primary" to={`/register?returnTo=${returnTo}`}>{suite.saleMode === "free" ? "Create free account" : "Continue to purchase"}</Link><Link className="text-button" to={`/login?returnTo=${returnTo}`}>Already have an account? Sign in</Link></div>
          : hasAccess
            ? <span className="success-status">Access active</span>
            : suite.saleMode === "free"
              ? <span className="muted">Sign in again to check access.</span>
              : <button className="button primary" disabled={checkoutBusy || accessLoading} onClick={buySuite}>{checkoutBusy ? "Opening secure checkout…" : accessLoading ? "Checking access…" : suite.saleMode === "subscription" ? "Subscribe with Stripe ↗" : "Buy with Stripe ↗"}</button>}
      </section>
      {checkoutState === "cancelled" && <Notice>Checkout was canceled; no payment was made.</Notice>}
      {accessMessage && <Notice>{accessMessage}</Notice>}
      {checkoutError && <Notice kind="error">{checkoutError}</Notice>}
      {suite.saleMode !== "free" && !hasAccess && <Notice>Purchase this Suite to unlock its SmartForms, Copilots, and Agents. The tools below stay locked until your purchase is confirmed.</Notice>}
      {suite.saleMode !== "free" && <section className="creator-data-notice">
        <Notice>The Suite creator can view your account name and email, submitted form answers or chat prompts, and AI responses from your runs. Your inputs are sent to OpenAI using the creator's personal key if saved, or Morrow's shared key when available. Avoid entering sensitive information.</Notice>
        {hasAccess && <label className="seller-consent"><input type="checkbox" checked={sellerDataConsent} onChange={(event) => setSellerDataConsent(event.target.checked)} /> I understand the creator can review my tool activity.</label>}
      </section>}
      <div className="public-assets-list">
        {allTools.map((tool) => <article className="public-asset" key={tool._id}>
          <span className={`asset-icon ${tool.kind === "agent" ? "sand" : "sky"}`}>{tool.kind === "agent" ? "✳" : "⇢"}</span>
          <div><h2>{tool.name}</h2><p>{tool.description || "A focused AI tool."}</p><span className="tag">{tool.kind === "agent" ? "Agent" : tool.mode === "copilot" ? "Copilot" : "SmartForm"}</span></div>
          <button className="text-button" disabled={!canRunTools} onClick={() => setActiveTool(tool)}>{canRunTools ? "Open tool →" : hasAccess ? "Accept notice first" : "Locked"}</button>
        </article>)}
        {!allTools.length && <EmptyState icon="▦" title="No tools in this Suite" description="The creator has not added any Flows or Agents." />}
      </div>
      {activeTool && canRunTools && <PublicToolRunner key={`${suite.slug}:${activeTool._id}`} suite={{ ...suite, slug }} tool={activeTool} sellerDataConsent={sellerDataConsent} />}
      <p className="small-copy muted public-seller-note">Secure payments and subscription billing are handled by Stripe.</p>
    </section>
  </main>;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const location = useLocation();
  useEffect(() => {
    api("/api/auth/me")
      .then(({ user: currentUser }) => setUser(currentUser))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);
  if (checking) return <div className="loading">Getting your workspace ready…</div>;
  const requestedPath = new URLSearchParams(location.search).get("returnTo") || "/workspace";
  const returnTo = requestedPath.startsWith("/") && !requestedPath.startsWith("//") ? requestedPath : "/workspace";
  return <Routes>
    <Route path="/" element={<LandingPage user={user} />} />
    <Route path="/suite/:slug" element={<PublicSuite user={user} />} />
    <Route path="/login" element={user ? <Navigate to={returnTo} replace /> : <AuthPage mode="login" onLogin={setUser} />} />
    <Route path="/register" element={user ? <Navigate to={returnTo} replace /> : <AuthPage mode="register" onLogin={setUser} />} />
    <Route path="/workspace" element={user ? <Workspace user={user} onLogout={() => setUser(null)} /> : <Navigate to="/login" replace />} />
    <Route path="*" element={<Navigate to={user ? "/workspace" : "/login"} replace />} />
  </Routes>;
}
