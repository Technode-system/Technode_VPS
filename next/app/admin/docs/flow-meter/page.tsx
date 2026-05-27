const connectionOnlineExample = `{
  "ID": "862360074067189",
  "MODEL": "FLOW METER",
  "Status": "Online",
  "Signal": 83,
  "Location": "PUMP STATION",
  "TS": "1778332093",
  "DT": "2026-03-31 12:33:21"
}`

const connectionOfflineExample = `{
  "ID": "862360074067189",
  "MODEL": "FLOW METER",
  "Status": "Offline",
  "Signal": 83,
  "Location": "PUMP STATION",
  "TS": "1778332093",
  "DT": "2026-03-31 12:33:21"
}`

const dataExample = `{
  "ID": "862360074067189",
  "Status": "Online",
  "Signal": 83,
  "Location": "PUMP STATION",
  "data": {
    "Flow Rate": 102.56,
    "Totalize": 13765.78
  },
  "TS": "1778332093",
  "DT": "2026-03-31 12:33:21"
}`

export default function AdminFlowDocsPage() {
  return (
    <div className="space-y-6 pb-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold">Admin Docs: Flow Meter Protocol</h1>
      </header>

      <section className="panel-surface rounded-2xl p-5">
        <h2 className="text-lg font-semibold">MQTT Topics</h2>
        <div className="mt-3 space-y-2 text-sm">
          <p>
            <span className="font-semibold">Connection topic:</span> <code>/{`{id}`}/connection</code>
          </p>
          <p>
            <span className="font-semibold">Data topic:</span> <code>/{`{id}`}/data</code>
          </p>
          <p className="text-muted-foreground">
            Worker subscribes to: <code>+/connection</code>, <code>/+/connection</code>, <code>+/data</code>, <code>/+/data</code>.
          </p>
        </div>
      </section>

      <section className="panel-surface rounded-2xl p-5">
        <h2 className="text-lg font-semibold">Validation Rules</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
          <li>
            <code>ID</code> must be numeric only.
          </li>
          <li>
            Topic unit id and payload <code>ID</code> must match exactly.
          </li>
          <li>
            Flow data payload must include <code>Flow Rate</code> or <code>Totalize</code> under <code>data</code>.
          </li>
        </ul>
      </section>

      <section className="panel-surface rounded-2xl p-5">
        <h2 className="text-lg font-semibold">Online/Offline Mapping</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
          <li>
            Primary status source is <code>/connection</code> payload <code>Status</code> with values <code>Online</code>/<code>Offline</code>.
          </li>
          <li>
            Data payloads are telemetry snapshots with direct flow metrics.
          </li>
        </ul>
      </section>

      <section className="panel-surface rounded-2xl p-5">
        <h2 className="text-lg font-semibold">JSON Examples</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <article className="rounded-xl border bg-white/80 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Connection Online</p>
            <pre className="overflow-x-auto rounded-lg bg-slate-950/95 p-3 text-xs text-slate-100">{connectionOnlineExample}</pre>
          </article>
          <article className="rounded-xl border bg-white/80 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Connection Offline</p>
            <pre className="overflow-x-auto rounded-lg bg-slate-950/95 p-3 text-xs text-slate-100">{connectionOfflineExample}</pre>
          </article>
          <article className="rounded-xl border bg-white/80 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Data Payload</p>
            <pre className="overflow-x-auto rounded-lg bg-slate-950/95 p-3 text-xs text-slate-100">{dataExample}</pre>
          </article>
        </div>
      </section>
    </div>
  )
}
