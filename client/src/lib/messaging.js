import { supabase } from './supabase'

const FULL_SELECT = 'id, sender_id, receiver_id, product_id, product_name, content, image_url, is_read, created_at'
const FALLBACK_SELECT = 'id, sender_id, receiver_id, product_name, content, is_read, created_at'

const isMissingColumnError = (error) => {
  const msg = String(error?.message || '')
  return /column .* does not exist|Could not find the .* column/i.test(msg)
}

export async function fetchParticipantNames(participantIds = []) {
  const uniqueIds = [...new Set(participantIds.filter(Boolean))]
  const names = new Map()
  if (!supabase || !uniqueIds.length) return names

  const { data } = await supabase
    .from('profiles')
    .select('id, full_name, business_name')
    .in('id', uniqueIds)

  ;(data || []).forEach((item) => {
    names.set(item.id, item.business_name || item.full_name || 'Marketplace user')
  })
  return names
}

export async function fetchUserMessages(userId) {
  if (!supabase || !userId) {
    return { messages: [], names: new Map(), error: null }
  }

  let result = await supabase
    .from('messages')
    .select(FULL_SELECT)
    .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
    .order('created_at', { ascending: true })

  if (result.error && isMissingColumnError(result.error)) {
    result = await supabase
      .from('messages')
      .select(FALLBACK_SELECT)
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
      .order('created_at', { ascending: true })
  }

  if (result.error) {
    return { messages: [], names: new Map(), error: result.error }
  }

  const raw = result.data || []
  const participantIds = raw.flatMap((message) => [message.sender_id, message.receiver_id]).filter((id) => id && id !== userId)
  const names = await fetchParticipantNames(participantIds)

  const messages = raw.map((message) => {
    const otherId = message.sender_id === userId ? message.receiver_id : message.sender_id
    return {
      ...message,
      participantId: otherId,
      participantName: names.get(otherId) || 'Conversation',
    }
  })

  return { messages, names, error: null }
}

export async function sendChatMessage({ senderId, receiverId, productId = null, productName = 'Product enquiry', content = '', attachmentFile = null }) {
  if (!supabase || !senderId) {
    return { data: null, error: new Error('Sign in to send messages.') }
  }
  if (!receiverId) {
    return { data: null, error: new Error('No recipient was found for this conversation.') }
  }
  if (senderId === receiverId) {
    return { data: null, error: new Error('You cannot send a message to your own account.') }
  }
  const trimmed = String(content || '').trim()
  if (!trimmed && !attachmentFile) {
    return { data: null, error: new Error('Write a message or attach an image before sending.') }
  }

  let imageUrl = null
  if (attachmentFile) {
    const extension = attachmentFile.name.split('.').pop() || 'png'
    const filePath = `${senderId}/${Date.now()}.${extension}`
    const { error: uploadError } = await supabase.storage
      .from('chat-images')
      .upload(filePath, attachmentFile, { upsert: true, contentType: attachmentFile.type || 'application/octet-stream' })

    if (uploadError) {
      return { data: null, error: new Error(`Attachment upload failed: ${uploadError.message}`) }
    }
    const { data: publicData } = supabase.storage.from('chat-images').getPublicUrl(filePath)
    imageUrl = publicData?.publicUrl || `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/chat-images/${filePath}`
  }

  const basePayload = {
    sender_id: senderId,
    receiver_id: receiverId,
    product_name: productName || 'Product enquiry',
    content: trimmed || 'Shared an attachment',
    is_read: false,
  }

  const fullPayload = {
    ...basePayload,
    ...(productId ? { product_id: productId } : {}),
    ...(imageUrl ? { image_url: imageUrl } : {}),
  }

  let insertResult = await supabase
    .from('messages')
    .insert(fullPayload)
    .select(FULL_SELECT)
    .single()

  if (insertResult.error && isMissingColumnError(insertResult.error)) {
    insertResult = await supabase
      .from('messages')
      .insert(basePayload)
      .select(FALLBACK_SELECT)
      .single()
  }

  return insertResult
}

export async function markThreadMessagesRead(userId, participantId) {
  if (!supabase || !userId || !participantId) return { error: null }
  const { error } = await supabase
    .from('messages')
    .update({ is_read: true })
    .eq('receiver_id', userId)
    .eq('sender_id', participantId)
    .eq('is_read', false)
  return { error }
}

export function groupMessageThreads({ messages, userId, pendingTarget = null }) {
  const grouped = new Map()

  if (pendingTarget?.participantId && pendingTarget.participantId !== userId) {
    grouped.set(pendingTarget.participantId, {
      participantId: pendingTarget.participantId,
      participantName: pendingTarget.participantName || 'Business',
      productName: pendingTarget.productName || 'Product enquiry',
      productId: pendingTarget.productId || null,
      messages: [],
      unreadCount: 0,
    })
  }

  ;(messages || []).forEach((message) => {
    const otherId = message.sender_id === userId ? message.receiver_id : message.sender_id
    if (!otherId || otherId === userId) return

    if (!grouped.has(otherId)) {
      grouped.set(otherId, {
        participantId: otherId,
        participantName: message.participantName && message.participantName !== 'Conversation'
          ? message.participantName
          : 'Marketplace user',
        productName: message.product_name || 'Product enquiry',
        productId: message.product_id || null,
        messages: [],
        unreadCount: 0,
      })
    }

    const thread = grouped.get(otherId)
    if (thread.participantName === 'Marketplace user' && message.participantName && message.participantName !== 'Conversation') {
      thread.participantName = message.participantName
    }
    if (!thread.messages.some((existing) => existing.id === message.id)) {
      thread.messages.push({
        ...message,
        isMine: message.sender_id === userId,
      })
      if (message.receiver_id === userId && !message.is_read) {
        thread.unreadCount += 1
      }
    }
  })

  return [...grouped.values()]
    .map((thread) => ({
      ...thread,
      messages: [...thread.messages].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)),
    }))
    .sort((a, b) => {
      const aTime = new Date(a.messages.at(-1)?.created_at || 0).getTime()
      const bTime = new Date(b.messages.at(-1)?.created_at || 0).getTime()
      if (aTime === bTime && pendingTarget?.participantId) {
        return a.participantId === pendingTarget.participantId ? -1 : 1
      }
      return bTime - aTime
    })
}
