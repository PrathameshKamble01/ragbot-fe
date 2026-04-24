const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

export async function ingestPdfFile(file) {
  const bytes = await file.arrayBuffer();

  const response = await fetch(`${API_BASE_URL}/api/chat/ingest`, {
    method: "POST",
    headers: {
      "Content-Type": file.type || "application/pdf",
    },
    body: bytes,
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      data?.message || `Ingestion failed with status ${response.status}`,
    );
  }
  // Returns { jobId: "uuid", message: "Ingestion started.", statusUrl: "..." }
  return data;
}

// NEW FUNCTION — add after ingestPdfFile
export async function getIngestionStatus(jobId) {
  const response = await fetch(
    `${API_BASE_URL}/api/chat/ingest/status/${jobId}`,
  );

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      data?.message || `Status check failed with status ${response.status}`,
    );
  }

  // Returns { jobId, status, message, chunks, ms }
  // status is one of: "QUEUED" | "PROCESSING" | "DONE" | "FAILED"
  return data;
}

export async function askRag(question) {
  const response = await fetch(`${API_BASE_URL}/api/chat/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ question }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      data?.message || `Ask failed with status ${response.status}`,
    );
  }

  return data?.answer || "";
}
