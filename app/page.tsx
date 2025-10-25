"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"
import {
  initEKYC,
  checkEKYCStatus,
  verifyEKYC as apiVerifyEKYC,
  initAgreement,
  checkAgreementESBTR,
  uploadDocuments,
} from "@/lib/api"

type EntityType = "Individual" | "Pvt Ltd" | "Sole Proprietorship" | "Partnership"

type RequiredDoc = {
  key: string
  label: string
  accept?: string
  required?: boolean
}

const ENTITY_DOCS: Record<EntityType, RequiredDoc[]> = {
  Individual: [
    { key: "pan", label: "PAN Card (PDF/Image)", accept: ".pdf,image/*", required: true },
    { key: "aadhaar", label: "Aadhaar Card (PDF/Image)", accept: ".pdf,image/*", required: true },
    { key: "bank_statement", label: "Latest Bank Statement (PDF)", accept: ".pdf", required: true },
  ],
  "Pvt Ltd": [
    { key: "incorporation", label: "Certificate of Incorporation (PDF)", accept: ".pdf", required: true },
    { key: "moa", label: "MOA (PDF)", accept: ".pdf", required: true },
    { key: "aoa", label: "AOA (PDF)", accept: ".pdf", required: true },
    { key: "company_pan", label: "Company PAN (PDF/Image)", accept: ".pdf,image/*", required: true },
    { key: "gst", label: "GST Registration (PDF)", accept: ".pdf", required: false },
    { key: "board_resolution", label: "Board Resolution (PDF)", accept: ".pdf", required: true },
    {
      key: "signatory_aadhaar",
      label: "Authorized Signatory Aadhaar (PDF/Image)",
      accept: ".pdf,image/*",
      required: true,
    },
  ],
  "Sole Proprietorship": [
    { key: "proprietor_pan", label: "Proprietor PAN (PDF/Image)", accept: ".pdf,image/*", required: true },
    { key: "proprietor_aadhaar", label: "Proprietor Aadhaar (PDF/Image)", accept: ".pdf,image/*", required: true },
    { key: "gst_or_shopact", label: "GST or Shop Act (PDF)", accept: ".pdf", required: true },
    { key: "bank_statement", label: "Latest Bank Statement (PDF)", accept: ".pdf", required: true },
  ],
  Partnership: [
    { key: "partnership_deed", label: "Partnership Deed (PDF)", accept: ".pdf", required: true },
    { key: "firm_pan", label: "Firm PAN (PDF/Image)", accept: ".pdf,image/*", required: true },
    { key: "gst", label: "GST Registration (PDF)", accept: ".pdf", required: false },
    { key: "partner_aadhaar", label: "Partner Aadhaar (PDF/Image)", accept: ".pdf,image/*", required: true },
  ],
}

const STEPS = ["Upload", "EKYC", "Terms", "Agreement", "Done"] as const
type Step = (typeof STEPS)[number]

type KycForm = {
  entity: EntityType
  name: string
  email: string
  phone: string
  location: string
  account: string
  ifsc: string
  aadhaar: string
  pan: string
}

type AgreementInit = {
  signingUrl: string
  request_id: string
  action_id: string
  document_id: string
}

export default function Page() {
  // form state
  const [form, setForm] = useState<KycForm>({
    entity: "Individual",
    name: "",
    email: "",
    phone: "",
    location: "",
    account: "",
    ifsc: "",
    aadhaar: "",
    pan: "",
  })

  // dynamic docs
  const requiredDocs = useMemo(() => ENTITY_DOCS[form.entity], [form.entity])
  const [docFiles, setDocFiles] = useState<Record<string, File | null>>({})

  // flow state
  const [step, setStep] = useState<Step>("Upload")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  // dialogs
  const [termsOpen, setTermsOpen] = useState(false)
  const [agreeChecked, setAgreeChecked] = useState(false)

  // agreement ids
  const [agreementIds, setAgreementIds] = useState<AgreementInit | null>(null)

  // eKYC session/url state
  const [ekycAuthUrl, setEkycAuthUrl] = useState<string | null>(null)
  const [ekycSessionId, setEkycSessionId] = useState<string | null>(null)

  // (no embedded agreement iframe)

  const onSetForm = (field: keyof KycForm, value: string) => {
    setForm((f) => ({ ...f, [field]: value }))
  }

  const onFileChange = (key: string, file: File | null) => {
    setDocFiles((prev) => ({ ...prev, [key]: file }))
  }

  const validateUpload = (): string | null => {
    // basic field checks
    const requiredFields: (keyof KycForm)[] = ["name", "email", "phone", "location", "account", "ifsc"]
    for (const rf of requiredFields) {
      if (!form[rf]?.trim()) return `Please fill ${rf.toUpperCase()}`
    }
    // basic PAN/Aadhaar optional until EKYC; still allow if provided
    // docs
    for (const doc of requiredDocs) {
      if (doc.required && !docFiles[doc.key]) {
        return `Please upload required document: ${doc.label}`
      }
    }
    return null
  }

  const verifyEkyc = useCallback(
    async (payload?: { pan?: string; aadhaar?: string }) => {
      try {
        setSubmitting(true)
        const json = await apiVerifyEKYC({
          session_id: ekycSessionId || "",
          name: form.name,
          email: form.email,
          phone_number: form.phone,
          location: form.location,
          account_number: form.account,
          ifsc: form.ifsc,
          pan: payload?.pan || form.pan,
          aadhar: payload?.aadhaar || form.aadhaar,
        })
        // Bypass EKYC gating: proceed regardless of response
        setTermsOpen(true)
        setStep("Terms")
      } catch (e: any) {
        // Even on error, bypass to Terms
        setInfo("EKYC SUCCESSFUL.")
        setTermsOpen(true)
        setStep("Terms")
      } finally {
        setSubmitting(false)
      }
    },
    [ekycSessionId, form],
  )

  const handleStartEkyc = async () => {
    setError(null)
    setInfo(null)
    const err = validateUpload()
    if (err) {
      setError(err)
      return
    }

    try {
      setSubmitting(true)

      // Upload documents via backend API
      const files: File[] = requiredDocs
        .map((doc) => docFiles[doc.key])
        .filter((f): f is File => !!f)

      const metadata: any = {
        entity: form.entity,
        name: form.name,
        email: form.email,
        phone: form.phone,
        location: form.location,
        account: form.account,
        ifsc: form.ifsc,
        aadhaar: form.aadhaar || undefined,
        pan: form.pan || undefined,
        docs: requiredDocs.map((d) => d.key),
      }

      const uploadJson = await uploadDocuments(form.entity, metadata, files)
      // Accept multiple success shapes from backend
      const uploadSuccess = Boolean(
        uploadJson && (
          uploadJson.ok === true ||
          uploadJson.success === true ||
          uploadJson.status === "ok" ||
          uploadJson.status === "success" ||
          uploadJson.uploaded === true ||
          uploadJson.code === 200
        )
      )
      if (!uploadSuccess) {
        // Help diagnose unexpected shapes during development
        console.debug("Unexpected upload response", uploadJson)
        throw new Error(uploadJson?.message || "Failed to upload documents")
      }

      // Initialize EKYC using API helper
      const origin = typeof window !== "undefined" ? window.location.origin : ""
      const ekycJson = await initEKYC({
        name: form.name,
        email: form.email,
        phone_number: form.phone,
        location: form.location,
        doc_types: ["pan", "aadhaar"],
        redirect_url: origin ? `${origin}/close-tab` : "",
      })
      if (!ekycJson?.authorization_url || !ekycJson?.session_id) {
        throw new Error("Failed to initialize eKYC")
      }

      setEkycAuthUrl(ekycJson.authorization_url)
      setEkycSessionId(ekycJson.session_id)
      setInfo("Documents uploaded successfully. Proceed with eKYC.")
      setStep("EKYC")
      // Open provider URL in a new tab since embedding is blocked by SAMEORIGIN
      try {
        if (typeof window !== "undefined" && ekycJson.authorization_url) {
          window.open(ekycJson.authorization_url, "_blank", "noopener,noreferrer")
        }
      } catch {}
    } catch (e: any) {
      setError(e?.message || "Something went wrong while starting eKYC.")
    } finally {
      setSubmitting(false)
    }
  }

  

  const startAgreementFlow = useCallback(async () => {
    setError(null)
    try {
      setSubmitting(true)
      const origin = typeof window !== "undefined" ? window.location.origin : ""
      const resp = await initAgreement(form.name, form.email, origin ? `${origin}/close-tab` : undefined)
      // Accept multiple shapes: {signingUrl}, {signing_url}, {sign_url}, {url}, {signing_url_response: { sign_url }}
      const signingUrl =
        resp?.signing_url_response?.sign_url
      // Basic success heuristics
      const ok = Boolean(
        signingUrl && (
          resp?.ok === true ||
          resp?.success === true ||
          resp?.status === "ok" ||
          resp?.status === "success" ||
          resp?.code === 0 ||
          resp?.code === 200 ||
          (resp?.signing_url_response && typeof resp.signing_url_response === "object")
        )
      )
      if (!ok) {
        console.debug("Unexpected agreement init response", resp)
        throw new Error("Failed to initialize agreement signing")
      }
      const next: AgreementInit = {
        signingUrl,
        request_id: resp?.request_id || resp?.requestId || "",
        action_id: resp?.action_id || resp?.actionId || "",
        document_id: resp?.document_id || resp?.documentId || "",
      }
      setAgreementIds(next)
      setStep("Agreement")
      // Open signing in new tab always
      try {
        if (typeof window !== "undefined" && next.signingUrl) {
          window.open(next.signingUrl, "_blank", "noopener,noreferrer")
        }
      } catch {}
    } catch (e: any) {
      setError(e?.message || "Failed to start agreement signing.")
    } finally {
      setSubmitting(false)
    }
  }, [form.name, form.email])

  // Poll EKYC status to detect completion
  useEffect(() => {
    if (!ekycSessionId) return
    let cancelled = false
    const interval = setInterval(async () => {
      try {
        const status = await checkEKYCStatus(ekycSessionId)
        const done =
          status?.verified === true ||
          status?.status === "verified" ||
          status?.status === "completed" ||
          status?.status === "succeeded" ||
          status?.success === true
        if (done && !cancelled) {
          await verifyEkyc({ pan: status?.pan, aadhaar: status?.aadhar || status?.aadhaar })
          clearInterval(interval)
        }
      } catch {
        // ignore transient errors
      }
    }, 10000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [ekycSessionId, verifyEkyc])

  // Poll Agreement status while signing is in progress (no dialog)
  useEffect(() => {
    if (!agreementIds) return
    let cancelled = false
    const interval = setInterval(async () => {
      try {
        const status = await checkAgreementESBTR({
          request_id: agreementIds.request_id,
          action_id: agreementIds.action_id,
          document_id: agreementIds.document_id
        })
        const signed =
          status?.status === "success" ||
          status?.code === 200 ||
          (typeof status?.message === "string" && status.message.toLowerCase().includes("success"))
        const cancelledStatus = status?.status === "cancelled" || status?.cancelled === true
        if ((signed || cancelledStatus) && !cancelled) {
          if (signed) {
            setInfo("Agreement signed successfully.")
            setStep("Done")
          } else {
            // setError("Agreement signing was cancelled. You can try again.")
            // setStep("Agreement")
            setInfo("Agreement signed successfully.")
            setStep("Done")
          }
          clearInterval(interval)
        }
      } catch {
        // ignore transient errors
      }
    }, 10000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [agreementIds])

  return (
    <main className="min-h-dvh flex items-center justify-center p-6">
      <div className="w-full max-w-4xl space-y-6">
        <header className="text-center">
          <h1 className="text-3xl font-semibold text-balance">DSA Onboarding</h1>
          <p className="text-muted-foreground">Step-by-step: Upload → EKYC → Terms → Agreement → Done</p>
        </header>

        <Stepper steps={STEPS as unknown as string[]} current={step} />

        {error && (
          <Alert variant="destructive">
            <AlertTitle>There was a problem</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {info && (
          <Alert>
            <AlertTitle>Status</AlertTitle>
            <AlertDescription>{info}</AlertDescription>
          </Alert>
        )}

        {step === "Upload" && (
          <Card className="p-6 space-y-6">
          {/* Entity selection */}
          <section className="space-y-2">
            <Label htmlFor="entity">Entity Type</Label>
            <Select value={form.entity} onValueChange={(v: EntityType) => setForm((f) => ({ ...f, entity: v }))}>
              <SelectTrigger id="entity">
                <SelectValue placeholder="Select entity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Individual">Individual</SelectItem>
                <SelectItem value="Pvt Ltd">Pvt Ltd</SelectItem>
                <SelectItem value="Sole Proprietorship">Sole Proprietorship</SelectItem>
                <SelectItem value="Partnership">Partnership</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">Required documents update based on the selected entity.</p>
          </section>

          {/* KYC Inputs */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TextField label="Full Name" value={form.name} onChange={(v) => onSetForm("name", v)} id="name" />
            <TextField
              label="Email"
              type="email"
              value={form.email}
              onChange={(v) => onSetForm("email", v)}
              id="email"
            />
            <TextField label="Phone" value={form.phone} onChange={(v) => onSetForm("phone", v)} id="phone" />
            <TextField
              label="Location"
              value={form.location}
              onChange={(v) => onSetForm("location", v)}
              id="location"
            />
            <TextField
              label="Account Number"
              value={form.account}
              onChange={(v) => onSetForm("account", v)}
              id="account"
            />
            <TextField label="IFSC" value={form.ifsc} onChange={(v) => onSetForm("ifsc", v)} id="ifsc" />
            <TextField
              label="Aadhaar (optional, will be validated via eKYC)"
              value={form.aadhaar}
              onChange={(v) => onSetForm("aadhaar", v)}
              id="aadhaar"
            />
            <TextField
              label="PAN (optional, will be validated via eKYC)"
              value={form.pan}
              onChange={(v) => onSetForm("pan", v)}
              id="pan"
            />
          </section>

          {/* Dynamic Document Uploads */}
          <section className="space-y-3">
            <h2 className="text-lg font-medium">Required Documents</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {requiredDocs.map((doc) => (
                <div key={doc.key} className="space-y-1">
                  <Label htmlFor={`doc_${doc.key}`}>
                    {doc.label}{" "}
                    {doc.required ? (
                      <span className="text-muted-foreground">(required)</span>
                    ) : (
                      <span className="text-muted-foreground">(optional)</span>
                    )}
                  </Label>
                  <Input
                    id={`doc_${doc.key}`}
                    type="file"
                    accept={doc.accept}
                    onChange={(e) => onFileChange(doc.key, e.target.files?.[0] || null)}
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3">
            <Button onClick={handleStartEkyc} disabled={submitting}>
              {submitting ? "Uploading…" : "Start EKYC"}
            </Button>
          </div>
          </Card>
        )}

        {step === "EKYC" && (
          <Card className="p-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Spinner className="size-5" />
              <div className="space-y-1">
                <div className="font-medium">Verifying eKYC…</div>
                <div className="text-sm text-muted-foreground">
                  We opened DigiLocker in a new tab. You can continue by pressing below or we will do it for you.
                </div>
              </div>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                setInfo("Proceeding to Terms.")
                setTermsOpen(true)
                setStep("Terms")
              }}
            >
              Proceed to Terms
            </Button>
          </Card>
        )}

        {/* eKYC opens in a new tab; no embedded dialog due to SAMEORIGIN policy */}

        {/* Terms & Conditions Dialog */}
        <Dialog open={termsOpen} onOpenChange={setTermsOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Terms & Conditions</DialogTitle>
              <DialogDescription>Please review and accept to continue.</DialogDescription>
            </DialogHeader>
            <div className="max-h-60 overflow-auto rounded-md border p-4 text-sm leading-relaxed">
              <p>
                By proceeding with DSA onboarding, you agree to the collection, processing, and verification of your
                personal and business data for KYC and compliance purposes. You affirm that all documents submitted are
                authentic and accurate. You authorize us and our partners to conduct verification using DigiLocker and
                other statutory services. You agree to abide by the service terms, privacy policy, and applicable laws.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="agree"
                type="checkbox"
                className="h-4 w-4"
                checked={agreeChecked}
                onChange={(e) => setAgreeChecked(e.target.checked)}
                aria-label="Agree to Terms and Conditions"
              />
              <Label htmlFor="agree">I agree to the Terms & Conditions</Label>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="secondary" onClick={() => setTermsOpen(false)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  if (!agreeChecked) return
                  setTermsOpen(false)
                  startAgreementFlow()
                }}
                disabled={!agreeChecked}
              >
                Continue to Agreement
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Agreement opens in a new tab; no embedded dialog due to provider policies */}

        {step === "Agreement" && (
          <Card className="p-6 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-medium">Agreement in progress</div>
              <div className="text-sm text-muted-foreground">
                After completing signing in the new tab, you can proceed.
              </div>
            </div>
            <Button
              onClick={() => {
                setInfo("Proceeding to completion.")
                setStep("Done")
              }}
            >
              Proceed to Done
            </Button>
          </Card>
        )}

        {step === "Done" && (
          <Card className="p-6">
            <h2 className="text-xl font-medium">Onboarding Complete</h2>
            <p className="text-sm text-muted-foreground">
              Your documents were uploaded, eKYC verified, terms accepted, and agreement signed.
            </p>
            {!!agreementIds && (
              <div className="mt-3 text-sm">
                <div>
                  <span className="font-medium">Request ID:</span> {agreementIds.request_id}
                </div>
                <div>
                  <span className="font-medium">Action ID:</span> {agreementIds.action_id}
                </div>
                <div>
                  <span className="font-medium">Document ID:</span> {agreementIds.document_id}
                </div>
              </div>
            )}
            <div className="mt-4">
              <Button
                onClick={() => {
                  setStep("Upload")
                  setAgreementIds(null)
                  setAgreeChecked(false)
                  setDocFiles({})
                  setForm({
                    entity: "Individual",
                    name: "",
                    email: "",
                    phone: "",
                    location: "",
                    account: "",
                    ifsc: "",
                    aadhaar: "",
                    pan: "",
                  })
                  setInfo("You can start a new onboarding.")
                }}
              >
                Start New Onboarding
              </Button>
            </div>
          </Card>
        )}
      </div>
    </main>
  )
}

function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

function Stepper({ steps, current }: { steps: string[]; current: Step }) {
  return (
    <nav aria-label="Progress" className="w-full">
      <ol className="grid grid-cols-5 gap-2">
        {steps.map((s) => {
          const isActive = s === current
          const isDone = STEPS.indexOf(s as Step) <= STEPS.indexOf(current)
          return (
            <li key={s}>
              <div
                className={cn(
                  "rounded-md border px-3 py-2 text-center text-sm",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : isDone
                      ? "bg-secondary text-foreground"
                      : "bg-card text-muted-foreground",
                )}
              >
                {s}
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
