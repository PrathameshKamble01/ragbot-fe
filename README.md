# RAG Chatbot Frontend (React)

Frontend for a PDF-based RAG chatbot backend.

## Features

- PDF upload and ingestion using `POST /api/chat/ingest`
- Chat question flow using `POST /api/chat/ask`
- Ingestion states: idle, uploading, processing, success, error
- Enter to send, Shift+Enter newline
- Retry button for failed ask calls
- Clear chat button (frontend-only)
- Last request latency display

## Run locally

1. Install dependencies:

	`npm install`

2. Start the dev server:

	`npm run dev`

3. Open the URL shown in terminal (default: `http://localhost:5173`)

## Backend endpoint base URL

Default backend URL is:

`http://localhost:8080`

To override it, create a `.env` file in the project root:

`VITE_API_BASE_URL=http://localhost:8080`

## Notes

- Backend contract is stateless for asking questions.
- Ingested knowledge is currently shared globally.
- If frontend/backend are on different origins, backend CORS must allow the frontend origin.
