"use client"

export default function CloseTabPage() {
  return (
    <main className="min-h-dvh w-full flex items-center justify-center p-6">
      <div className="text-center space-y-2">
        <h1 className="text-2xl md:text-3xl font-semibold">You can close this tab now</h1>
        <p className="text-sm text-muted-foreground">This window is only used to complete the external verification/signing.</p>
      </div>
    </main>
  )
}
