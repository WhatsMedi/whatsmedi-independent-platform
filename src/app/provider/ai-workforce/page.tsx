import Link from "next/link"
import { whatsMediAgentWorkforce } from "@/whatsmedi/agent-runtime/agents/workforce"

export default function AiWorkforcePage() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10 text-slate-950">
      <div className="mx-auto max-w-6xl">
        <Link href="/provider" className="text-sm font-medium text-emerald-700">
          ← Provider Portal
        </Link>

        <header className="mt-8 mb-8">
          <p className="text-sm font-medium tracking-wide text-emerald-700">
            WHATSMEDI AI
          </p>
          <h1 className="mt-2 text-3xl font-semibold">AI Workforce</h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            Planned healthcare assistants. Live model execution is not connected in this workspace.
          </p>
        </header>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {whatsMediAgentWorkforce.map((agent) => (
            <article
              key={agent.id}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-semibold">{agent.name}</h2>
                  <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-400">
                    {agent.id}
                  </p>
                </div>

                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                  Not connected
                </span>
              </div>

              <p className="mt-4 text-sm leading-6 text-slate-600">
                {agent.description}
              </p>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Capabilities
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {agent.capabilities.map((capability) => (
                    <span
                      key={capability}
                      className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700"
                    >
                      {capability}
                    </span>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  )
}
