import { Landmark, LogIn, RotateCw } from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { LiquidGlass } from "@/components/ui/glasscn/liquid-glass"

const STEPS = [
  "Connect a bank and pick the checking, savings and credit card accounts you want to see",
  "Repeat for each bank you use. You can add more later with Connect",
  "Plaid pulls up to 24 months of history. Older transactions can take a few minutes to arrive, so sync again after connecting",
]

export function SignOutButton({ onSignOut }: { onSignOut: () => void }) {
  return (
    <button
      type="button"
      onClick={onSignOut}
      className="rounded-md px-2 py-1 text-[13px] font-normal text-ink-3 transition-colors duration-150 hover:bg-white/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      Sign out
    </button>
  )
}

function Shell({ children, onSignOut }: { children: ReactNode; onSignOut?: () => void }) {
  return (
    <div className="ledger-paper flex min-h-svh flex-col">
      <header className="flex items-center justify-between px-6 pt-6 text-[15px] font-medium text-ink-2 sm:px-8">
        Finances
        {onSignOut && <SignOutButton onSignOut={onSignOut} />}
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <LiquidGlass
          blur={3}
          refraction={70}
          bezel={0.2}
          saturation={1.4}
          className="w-full max-w-[560px] rounded-[28px] bg-white/[0.045] p-8 shadow-[inset_0_1px_0_rgb(255_255_255/0.1),0_24px_64px_-24px_rgb(0_0_0/0.7)] sm:p-10"
        >
          {children}
        </LiquidGlass>
      </main>
    </div>
  )
}

type ConnectPanelProps = {
  setupProblem: string | null
  environment: string
  hosted: boolean
  connecting: boolean
  onConnect: () => void
  onSignOut: () => void
}

export function ConnectPanel({ setupProblem, environment, hosted, connecting, onConnect, onSignOut }: ConnectPanelProps) {
  return (
    <Shell onSignOut={hosted ? onSignOut : undefined}>
      <h1 className="text-[28px] leading-9 font-medium tracking-[-0.01em] text-ink">Connect your accounts</h1>
      <p className="mt-3 max-w-[48ch] text-[15px] leading-6 text-ink-2">
        Link your banks through Plaid to see balances, spending, a 90-day forecast and a plan for every paycheck. You log in inside Plaid&apos;s
        window. This app only keeps Plaid&apos;s access tokens and your synced data,{" "}
        {hosted ? "in your database with the tokens encrypted." : "in a file on this computer."}
      </p>

      {setupProblem ? (
        <div className="mt-8 rounded-xl border border-loss/40 bg-loss/[0.08] p-4" role="alert">
          <p className="text-[14px] font-medium text-ink">Plaid isn&apos;t set up yet</p>
          <p className="mt-1 text-[13px] leading-5 text-ink-2">{setupProblem}</p>
        </div>
      ) : (
        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button onClick={onConnect} disabled={connecting} className="h-11 gap-2 rounded-full px-5 text-[15px]">
            <Landmark aria-hidden className="size-[18px]" strokeWidth={1.5} />
            {connecting ? "Opening Plaid" : "Connect a bank"}
          </Button>
          {environment === "sandbox" && <span className="text-[13px] text-ink-3">Sandbox mode shows Plaid&apos;s test banks only</span>}
        </div>
      )}

      <ol className="mt-10 flex flex-col gap-3 border-t border-hairline pt-6">
        {STEPS.map((step, index) => (
          <li key={step} className="grid grid-cols-[20px_1fr] gap-2 text-[13px] leading-5 text-ink-2">
            <span className="font-mono text-ink-3">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
    </Shell>
  )
}

const SIGN_IN_PROBLEMS: Record<string, string> = {
  cancelled: "Google sign-in was cancelled",
  expired: "That sign-in expired or started in another tab. Try again",
  "not-allowed": "That Google account isn't allowed here. Add it to ALLOWED_EMAILS in Vercel, then redeploy",
  failed: "Google sign-in didn't work. Try again",
}

function signInProblem() {
  const code = new URLSearchParams(window.location.search).get("signin")
  return code === null ? null : (SIGN_IN_PROBLEMS[code] ?? SIGN_IN_PROBLEMS.failed)
}

export function SignIn() {
  const [problem] = useState(signInProblem)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("signin")) window.history.replaceState(null, "", window.location.pathname)
  }, [])

  return (
    <Shell>
      <h1 className="text-[28px] leading-9 font-medium tracking-[-0.01em] text-ink">Sign in</h1>
      <p className="mt-3 text-[15px] leading-6 text-ink-2">Use a Google account on this dashboard&apos;s allowed list</p>
      {problem && (
        <p role="alert" className="mt-6 rounded-xl border border-loss/40 bg-loss/[0.08] p-4 text-[13px] leading-5 text-ink">
          {problem}
        </p>
      )}
      <Button nativeButton={false} render={<a href="/api/auth/google" />} className="mt-8 h-11 gap-2 rounded-full px-5 text-[15px]">
        <LogIn aria-hidden className="size-[18px]" strokeWidth={1.5} />
        Continue with Google
      </Button>
    </Shell>
  )
}

export function LoadProblem({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Shell>
      <h1 className="text-[28px] leading-9 font-medium tracking-[-0.01em] text-ink">Couldn&apos;t load your data</h1>
      <p className="mt-3 text-[15px] leading-6 text-ink-2" role="alert">
        {message}
      </p>
      <Button onClick={onRetry} className="mt-8 h-11 gap-2 rounded-full px-5 text-[15px]">
        <RotateCw aria-hidden className="size-[18px]" strokeWidth={1.5} />
        Try again
      </Button>
    </Shell>
  )
}

export function Loading() {
  return (
    <div className="ledger-paper flex min-h-svh flex-col">
      <header className="px-6 pt-6 text-[15px] font-medium text-ink-2 sm:px-8">Finances</header>
      <main className="flex flex-1 items-center justify-center text-[14px] text-ink-3" aria-busy>
        Loading your accounts
      </main>
    </div>
  )
}
