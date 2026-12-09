import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCheck,
  MessageCircle,
  Paperclip,
  Send,
  X,
} from 'lucide-react'
import { initials } from '../constants/marketplace'
import {
  fetchParticipantNames,
  groupMessageThreads,
  markThreadMessagesRead,
  sendChatMessage,
} from '../lib/messaging'

function ChatWorkspace({
  userId,
  messages,
  setMessages,
  namesMapRef,
  loading,
  errorMessage,
  pendingTarget,
  onClearPendingTarget,
  kicker = 'Inbox',
  emptyTitle = 'No messages yet.',
  emptyDescription = 'Conversations will appear here.',
  roleSubtitle = 'Conversation',
}) {
  const threads = useMemo(
    () => groupMessageThreads({ messages, userId, pendingTarget }),
    [messages, userId, pendingTarget],
  )

  const [selectedParticipantId, setSelectedParticipantId] = useState(null)
  const [chatOpen, setChatOpen] = useState(true)
  const [draft, setDraft] = useState('')
  const [attachment, setAttachment] = useState(null)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const chatEndRef = useRef(null)

  const activeParticipantId = pendingTarget?.participantId || selectedParticipantId || threads[0]?.participantId || null
  const activeThread = threads.find((thread) => thread.participantId === activeParticipantId) || threads[0] || null

  useEffect(() => {
    if (!activeThread || !userId || !chatOpen) return
    if (activeThread.unreadCount <= 0) return

    const unreadIds = activeThread.messages
      .filter((message) => message.receiver_id === userId && !message.is_read)
      .map((message) => message.id)

    if (!unreadIds.length) return

    setMessages((current) =>
      current.map((message) => (unreadIds.includes(message.id) ? { ...message, is_read: true } : message)),
    )
    markThreadMessagesRead(userId, activeThread.participantId)
  }, [activeThread, chatOpen, setMessages, userId])

  useEffect(() => {
    if (chatOpen && activeThread?.messages?.length) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [chatOpen, activeThread?.participantId, activeThread?.messages?.length])

  const openThread = (participantId) => {
    if (pendingTarget?.participantId && pendingTarget.participantId !== participantId) {
      onClearPendingTarget?.()
    }
    setSelectedParticipantId(participantId)
    setChatOpen(true)
    setSendError('')
  }

  const handleSend = async (event) => {
    event.preventDefault()
    if (!activeThread || (!draft.trim() && !attachment)) return

    setSending(true)
    setSendError('')

    const { data, error } = await sendChatMessage({
      senderId: userId,
      receiverId: activeThread.participantId,
      productId: activeThread.productId,
      productName: activeThread.productName,
      content: draft,
      attachmentFile: attachment,
    })

    setSending(false)

    if (error || !data) {
      setSendError(error?.message || 'Unable to send message.')
      return
    }

    let resolvedName = activeThread.participantName
    if ((!resolvedName || resolvedName === 'Marketplace user') && namesMapRef?.current) {
      const fetched = await fetchParticipantNames([activeThread.participantId])
      if (fetched.has(activeThread.participantId)) {
        resolvedName = fetched.get(activeThread.participantId)
        namesMapRef.current.set(activeThread.participantId, resolvedName)
      }
    }

    setMessages((current) => {
      if (current.some((item) => item.id === data.id)) return current
      return [
        ...current,
        {
          ...data,
          participantId: activeThread.participantId,
          participantName: resolvedName || 'Marketplace user',
        },
      ]
    })

    setSelectedParticipantId(activeThread.participantId)
    onClearPendingTarget?.()
    setDraft('')
    setAttachment(null)
  }

  return (
    <div className="buyer-content">
      <div className="buyer-section-heading">
        <div>
          <p className="buyer-kicker">{kicker}</p>
          <h2>Messages</h2>
        </div>
      </div>

      {errorMessage && (
        <div className="auth-status error" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} />
          <span>{errorMessage}</span>
        </div>
      )}

      {loading ? (
        <div className="dashboard-empty">
          <MessageCircle size={32} />
          <h3>Loading messages...</h3>
        </div>
      ) : threads.length ? (
        <div className={chatOpen ? 'message-layout buyer-message-layout chat-is-open' : 'message-layout buyer-message-layout'}>
          <div className="conversation-list">
            {threads.map((thread) => {
              const lastMsg = thread.messages.at(-1)
              const isActive = activeThread?.participantId === thread.participantId
              return (
                <button
                  key={thread.participantId}
                  type="button"
                  className={isActive ? 'conversation active' : 'conversation'}
                  onClick={() => openThread(thread.participantId)}
                >
                  <span className="conversation-avatar">{initials(thread.participantName)}</span>
                  <span>
                    <strong>{thread.participantName}</strong>
                    <small>{lastMsg?.content || `Ask about ${thread.productName}`}</small>
                  </span>
                  {thread.unreadCount > 0 && <b>{thread.unreadCount}</b>}
                </button>
              )
            })}
          </div>

          {chatOpen && activeThread ? (
            <div className="chat-panel">
              <div className="chat-head">
                <span className="conversation-avatar">{initials(activeThread.participantName)}</span>
                <div>
                  <strong>{activeThread.participantName}</strong>
                  <small>{activeThread.productName || roleSubtitle}</small>
                </div>
                <button type="button" className="message-close-button" onClick={() => setChatOpen(false)} aria-label="Close chat">
                  <X size={16} />
                </button>
              </div>

              <div className="chat-body" style={{ maxHeight: 420, overflowY: 'auto' }}>
                {activeThread.messages.length ? activeThread.messages.map((message) => (
                  <div key={message.id} style={{ marginBottom: 14 }}>
                    <div className={message.isMine ? 'chat-bubble sent' : 'chat-bubble received'}>
                      {message.image_url && (
                        <img
                          src={message.image_url}
                          alt="Shared attachment"
                          style={{ display: 'block', maxWidth: 220, borderRadius: 8, marginBottom: 6 }}
                        />
                      )}
                      {message.content && <div>{message.content}</div>}
                    </div>
                    <div className={message.isMine ? 'chat-time right' : 'chat-time'} style={{ marginBottom: 0 }}>
                      {message.created_at ? new Date(message.created_at).toLocaleString() : 'Just now'}
                      {message.isMine && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, marginLeft: 8 }}>
                          {message.is_read ? <CheckCheck size={12} /> : <Check size={12} />}
                          {message.is_read ? 'Seen' : 'Delivered'}
                        </span>
                      )}
                    </div>
                  </div>
                )) : (
                  <div className="chat-bubble received">
                    Start a conversation about {activeThread.productName || 'this listing'}.
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {sendError && (
                <p className="auth-status error" style={{ margin: '0 14px 8px' }}>
                  <AlertCircle size={15} />
                  <span>{sendError}</span>
                </p>
              )}

              {attachment && (
                <div style={{ padding: '0 14px 8px', fontSize: '0.74rem', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Paperclip size={13} />
                  <span>{attachment.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    style={{ border: 0, background: 'transparent', color: 'var(--coral)', padding: 0 }}
                    aria-label="Remove attachment"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              <form className="chat-compose" onSubmit={handleSend}>
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Write a message..."
                  aria-label="Write a message"
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => setAttachment(event.target.files?.[0] || null)}
                  style={{ display: 'none' }}
                  id={`chat-attachment-${activeThread.participantId}`}
                />
                <label
                  htmlFor={`chat-attachment-${activeThread.participantId}`}
                  className="buyer-icon-button"
                  style={{ cursor: 'pointer', padding: '0 8px' }}
                  title="Attach image"
                  aria-label="Attach image"
                >
                  <Paperclip size={16} />
                </label>
                <button
                  type="submit"
                  disabled={sending || (!draft.trim() && !attachment)}
                  aria-label="Send message"
                  title="Send message"
                >
                  <Send size={15} />
                </button>
              </form>
            </div>
          ) : (
            <div className="dashboard-empty" style={{ minHeight: 280 }}>
              <MessageCircle size={32} />
              <h3>Select a conversation</h3>
              <p>Open a thread on the left to view and reply to messages.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="dashboard-empty">
          <MessageCircle size={32} />
          <h3>{emptyTitle}</h3>
          <p>{emptyDescription}</p>
        </div>
      )}
    </div>
  )
}

export default ChatWorkspace
