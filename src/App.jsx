import { useEffect, useMemo, useRef, useState } from 'react'
import { askRag, ingestPdfFile, getIngestionStatus } from './services/chatApi'
import './App.css'

function App() {
  const [selectedFile, setSelectedFile] = useState(null)
  const [ingestStatus, setIngestStatus] = useState('idle')
  const [ingestMessage, setIngestMessage] = useState('')
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([])
  const [isAsking, setIsAsking] = useState(false)
  const [failedQuestion, setFailedQuestion] = useState('')
  const [lastLatencyMs, setLastLatencyMs] = useState(null)
  const chatBodyRef = useRef(null)
  const [ingestJobId, setIngestJobId] = useState(null)

  const canAsk = ingestStatus === 'success' && !isAsking

  const ingestStatusLabel = useMemo(() => {
    if (ingestStatus === 'uploading') return 'Uploading...'
    if (ingestStatus === 'processing') return 'Processing document...'
    if (ingestStatus === 'success') return 'Document ready for chat'
    if (ingestStatus === 'error') return 'Ingestion failed'
    return 'No document ingested yet'
  }, [ingestStatus])

  useEffect(() => {
    const container = chatBodyRef.current
    if (!container) return
    container.scrollTop = container.scrollHeight
  }, [messages, isAsking])

  function appendMessage(role, content, meta = {}) {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`
    setMessages((current) => [...current, { id, role, content, ...meta }])
  }

  function validatePdf(file) {
    const maxSizeMb = 20
    const maxBytes = maxSizeMb * 1024 * 1024

    if (!file) {
      throw new Error('Please select a PDF file before uploading.')
    }
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      throw new Error('Only .pdf files are supported.')
    }
    if (file.size === 0) {
      throw new Error('The selected file is empty.')
    }
    if (file.size > maxBytes) {
      throw new Error(`Please upload a file smaller than ${maxSizeMb} MB.`)
    }
  }

  async function handleIngest(event) {
    event.preventDefault()

    try {
      validatePdf(selectedFile)
      setIngestMessage('')
      setIngestJobId(null)
      setIngestStatus('uploading')

      // Step 1: Upload PDF → backend returns { jobId, message, statusUrl }
      const { jobId, message } = await ingestPdfFile(selectedFile)
      setIngestJobId(jobId)
      setIngestStatus('processing')
      setIngestMessage(message || 'Processing document...')

      // Step 2: Poll every 1.5s until DONE or FAILED
      await new Promise((resolve, reject) => {
        const poll = setInterval(async () => {
          try {
            const job = await getIngestionStatus(jobId)

            // Show live progress: "Uploading 42 chunks to Pinecone..."
            setIngestMessage(
              job.chunks > 0
                ? `${job.message} (${job.chunks} chunks)`
                : job.message
            )

            if (job.status === 'DONE') {
              clearInterval(poll)
              setIngestStatus('success')
              setMessages([])
              setFailedQuestion('')
              setIngestMessage(
                `Document ready — ${job.chunks} chunks ingested in ${job.ms}ms`
              )
              resolve()
            } else if (job.status === 'FAILED') {
              clearInterval(poll)
              reject(new Error(job.message || 'Ingestion failed on the server.'))
            }
          } catch (pollErr) {
            clearInterval(poll)
            reject(pollErr)
          }
        }, 1500)
      })

    } catch (error) {
      setIngestStatus('error')
      setIngestMessage(error.message || 'Ingestion failed.')
    }
  }

  async function submitQuestion(nextQuestion) {
    const trimmed = nextQuestion.trim()
    if (!trimmed || !canAsk) return

    appendMessage('user', trimmed)
    setQuestion('')
    setIsAsking(true)
    setFailedQuestion('')

    const start = Date.now()
    try {
      const answer = await askRag(trimmed)
      const elapsed = Date.now() - start
      setLastLatencyMs(elapsed)
      appendMessage('assistant', answer || 'No answer was returned by the backend.')
    } catch (error) {
      setFailedQuestion(trimmed)
      appendMessage('error', error.message || 'Unable to get answer right now.', {
        retryQuestion: trimmed,
      })
    } finally {
      setIsAsking(false)
    }
  }

  function handleChatSubmit(event) {
    event.preventDefault()
    submitQuestion(question)
  }

  function handleQuestionKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submitQuestion(question)
    }
  }

  function clearChat() {
    setMessages([])
    setFailedQuestion('')
    setQuestion('')
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <p className="eyebrow">RAG Assistant</p>
        <h1>Ask your PDF with confidence</h1>
        <p className="subhead">
          Upload a document, ingest it, and ask grounded questions against your backend.
        </p>
      </header>

      <section className="grid-layout">
        <aside className="panel upload-panel">
          <h2>1. Upload and ingest</h2>
          <p className="hint">Supported format: PDF. Current knowledge base is shared globally.</p>

          <form onSubmit={handleIngest} className="upload-form">
            <label htmlFor="pdf-file" className="file-label">
              Select PDF file
            </label>
            <input
              id="pdf-file"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => {
                setSelectedFile(event.target.files?.[0] || null)
                setIngestMessage('')
                if (ingestStatus === 'error') {
                  setIngestStatus('idle')
                }
              }}
            />
            <p className="selected-file">
              {selectedFile ? `Selected: ${selectedFile.name}` : 'No file selected'}
            </p>
            <button type="submit" disabled={ingestStatus === 'uploading' || ingestStatus === 'processing'}>
              {ingestStatus === 'uploading' || ingestStatus === 'processing'
                ? 'Ingesting...'
                : 'Ingest document'}
            </button>
          </form>

          <div className={`status-card status-${ingestStatus}`} role="status" aria-live="polite">
            <p className="status-title">{ingestStatusLabel}</p>
            {ingestMessage ? <p className="status-message">{ingestMessage}</p> : null}
          </div>

          {/* <ul className="legend">
            <li>Input unlocks only after successful ingestion</li>
            <li>Ask endpoint is stateless per request</li>
            <li>Use VITE_API_BASE_URL to point to another backend host</li>
          </ul> */}
        </aside>

        <section className="panel chat-panel">
          <div className="chat-top">
            <h2>2. Chat</h2>
            <div className="chat-actions">
              {lastLatencyMs !== null ? <span className="latency">Last: {lastLatencyMs}ms</span> : null}
              <button type="button" className="ghost" onClick={clearChat} disabled={messages.length === 0}>
                Clear chat
              </button>
            </div>
          </div>

          <div className="chat-body" ref={chatBodyRef}>
            {messages.length === 0 ? (
              <div className="empty-state">
                <p>Ask about summaries, policies, clauses, timelines, or key points from your uploaded PDF.</p>
              </div>
            ) : (
              messages.map((message) => (
                <article key={message.id} className={`bubble bubble-${message.role}`}>
                  <p>{message.content}</p>
                  {message.role === 'error' && message.retryQuestion ? (
                    <button
                      type="button"
                      className="retry"
                      onClick={() => submitQuestion(message.retryQuestion)}
                      disabled={isAsking}
                    >
                      Retry
                    </button>
                  ) : null}
                </article>
              ))
            )}

            {isAsking ? <p className="typing">Assistant is thinking...</p> : null}
          </div>

          <form className="composer" onSubmit={handleChatSubmit}>
            <textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={handleQuestionKeyDown}
              placeholder={
                ingestStatus === 'success'
                  ? 'Type your question. Press Enter to send, Shift+Enter for newline.'
                  : 'Ingest a PDF document first to unlock chat.'
              }
              disabled={!canAsk}
              rows={3}
            />
            <button type="submit" disabled={!canAsk || question.trim().length === 0}>
              {isAsking ? 'Sending...' : 'Send'}
            </button>
          </form>

          {failedQuestion ? <p className="retry-note">Last failed question ready to retry.</p> : null}
        </section>
      </section>
    </main>
  )
}

export default App
