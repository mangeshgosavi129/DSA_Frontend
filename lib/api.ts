const BASE_URL = "http://localhost:8000";

// Initialize EKYC
export async function initEKYC(payload: {
  name: string;
  email: string;
  phone_number: string;
  location: string;
  doc_types?: string[];
  redirect_url?: string;
}) {
  const res = await fetch(`${BASE_URL}/ekyc/init`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

// Check EKYC session status
export async function checkEKYCStatus(session_id: string) {
  const res = await fetch(`${BASE_URL}/ekyc/status/${session_id}`);
  return res.json();
}

// Verify EKYC
export async function verifyEKYC(payload: {
  session_id: string;
  name: string;
  email: string;
  phone_number: string;
  location?: string;
  account_number?: string;
  ifsc?: string;
  pan?: string;
  aadhar?: string;
}) {
  const res = await fetch(`${BASE_URL}/ekyc/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

// Initialize Agreement
export async function initAgreement(name: string, email: string, redirect_url?: string) {
  const params = new URLSearchParams({ name, email });
  if (redirect_url) params.set("redirect_url", redirect_url);
  const res = await fetch(`${BASE_URL}/agreement/init?${params.toString()}`, {
    method: "POST",
  });
  return res.json();
}

// ESBTR Agreement Status
export async function checkAgreementESBTR(payload: {
  request_id: string;
  action_id: string;
  document_id: string;
}) {
  const { request_id, action_id, document_id } = payload;
  const params = new URLSearchParams({ request_id, action_id, document_id });
  const res = await fetch(`${BASE_URL}/agreement/esbtr?${params.toString()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" }
  });
  // Try JSON first; if not JSON, fall back to text and wrap it
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return res.json();
  }
  try {
    return await res.json();
  } catch {
    const text = await res.text();
    return { ok: res.ok, code: res.status, message: text } as any;
  }
}

// Upload Documents
export async function uploadDocuments(
  entity_type: string,
  metadata: any,
  files: File[]
) {
  const formData = new FormData();
  formData.append("entity_type", entity_type);
  if (metadata) formData.append("metadata", JSON.stringify(metadata));
  files.forEach((file) => formData.append("files", file));

  const res = await fetch(`${BASE_URL}/upload-docs`, {
    method: "POST",
    body: formData,
  });
  return res.json();
}
