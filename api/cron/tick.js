
/**
 * Vercel Cron Handler: /api/cron/tick
 *
 * Features:
 * - Secure cron authentication
 * - Multi-provider AI execution
 * - Request timeout protection
 * - Supabase execution logging
 * - Resend email notifications
 * - Improved error handling
 * - Input validation
 * - Execution monitoring
 */

export const SUPPORTED_CRON_PROVIDERS = [
  'openai',
  'anthropic',
  'gemini',
  'openrouter',
]

const MAX_AUTOMATIONS = 10
const REQUEST_TIMEOUT = 30000
const MAX_OUTPUT_LENGTH = 50000

const DEFAULT_MODELS = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-sonnet-20241022',
  gemini: 'gemini-2.5-flash',
  openrouter: 'openai/gpt-4o-mini',
}

/**
 * Common validation helpers
 */

function validateString(value, name, maxLength = 10000) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Invalid or missing ${name}`)
  }

  if (value.length > maxLength) {
    throw new Error(`${name} exceeds maximum length`)
  }

  return value.trim()
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char])
}

function getErrorMessage(error) {
  return error instanceof Error
    ? error.message
    : 'An unexpected execution error occurred'
}

/**
 * HTTP request with timeout protection
 */

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController()

  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT
  )

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('External API request timed out')
    }

    throw new Error(`Network request failed: ${error.message}`)
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * Build provider request
 */

export function buildCronRequest(
  provider = 'openai',
  apiKey,
  model,
  systemPrompt,
  userMessage
) {
  const normalizedProvider = provider.toLowerCase()

  validateString(apiKey, 'API key')
  
  const system = systemPrompt || 'You are an AI assistant.'
  const message = userMessage || 'Scheduled run'
  const selectedModel = model || DEFAULT_MODELS[normalizedProvider]

  if (!SUPPORTED_CRON_PROVIDERS.includes(normalizedProvider)) {
    throw new Error(`Unsupported provider: ${normalizedProvider}`)
  }

  const headers = {
    'Content-Type': 'application/json',
  }

  let url
  let body

  switch (normalizedProvider) {
    case 'anthropic':
      url = 'https://api.anthropic.com/v1/messages'

      Object.assign(headers, {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      })

      body = {
        model: selectedModel,
        max_tokens: 4096,
        system,
        messages: [
          { role: 'user', content: message },
        ],
      }
      break

    case 'gemini':
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(selectedModel)}:generateContent`

      headers['x-goog-api-key'] = apiKey

      body = {
        systemInstruction: {
          parts: [{ text: system }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: message }],
          },
        ],
        generationConfig: {
          maxOutputTokens: 4096,
        },
      }
      break

    case 'openrouter':
      url = 'https://openrouter.ai/api/v1/chat/completions'

      headers.Authorization = `Bearer ${apiKey}`
      headers['HTTP-Referer'] = 'https://iloveagents.ai'
      headers['X-Title'] = 'ILoveAgents'

      body = {
        model: selectedModel,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: message },
        ],
        max_tokens: 4096,
      }
      break

    default:
      url = 'https://api.openai.com/v1/chat/completions'

      headers.Authorization = `Bearer ${apiKey}`

      body = {
        model: selectedModel,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: message },
        ],
        max_tokens: 4096,
      }
  }

  return { url, headers, body }
}

/**
 * Parse AI provider responses
 */

export function parseCronResponse(provider, json) {
  if (!json || typeof json !== 'object') {
    throw new Error('Invalid AI provider response')
  }

  let output

  switch ((provider || 'openai').toLowerCase()) {
    case 'anthropic':
      output = json.content
        ?.filter((item) => item.type === 'text')
        .map((item) => item.text)
        .join('\n')
      break

    case 'gemini':
      if (json.promptFeedback?.blockReason) {
        throw new Error('Gemini blocked the request')
      }

      output = json.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || '')
        .join('')
      break

    default:
      output = json.choices?.[0]?.message?.content

      if (Array.isArray(output)) {
        output = output
          .map((item) => item.text || '')
          .join('')
      }
  }

  if (typeof output !== 'string' || !output.trim()) {
    throw new Error('No usable output returned by AI provider')
  }

  return output.slice(0, MAX_OUTPUT_LENGTH)
}

/**
 * Parse provider error responses
 */

async function getApiError(response, provider) {
  const text = await response.text().catch(() => '')

  let detail = text

  try {
    const json = JSON.parse(text)

    detail =
      json.error?.message ||
      json.message ||
      json.error ||
      text
  } catch {
    // Keep original response text
  }

  return `${provider} API error (${response.status}): ${
    String(detail).slice(0, 500)
  }`
}

/**
 * Execute AI provider request
 */

async function executeAIRequest({
  provider,
  apiKey,
  model,
  systemPrompt,
  userMessage,
}) {
  const request = buildCronRequest(
    provider,
    apiKey,
    model,
    systemPrompt,
    userMessage
  )

  const response = await fetchWithTimeout(request.url, {
    method: 'POST',
    headers: request.headers,
    body: JSON.stringify(request.body),
  })

  if (!response.ok) {
    throw new Error(await getApiError(response, provider))
  }

  const json = await response.json()

  return parseCronResponse(provider, json)
}

/**
 * Send email notification through Resend
 */

export async function sendCronEmailNotification(
  apiKey,
  { to, name, output }
) {
  validateString(apiKey, 'Resend API key')
  validateString(to, 'notification email')
  validateString(name, 'automation name')

  const safeName = escapeHtml(name)
  const safeOutput = escapeHtml(output)

  const response = await fetchWithTimeout(
    'https://api.resend.com/emails',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: 'Open Agents Hub <automations@openagentshub.dev>',
        to: [to],
        subject: `[Open Agents Hub] Completed: ${name}`,
        html: `
          <div style="font-family:Arial,sans-serif">
            <h2>${safeName} - Execution Result</h2>
            <pre style="white-space:pre-wrap;word-break:break-word">${safeOutput}</pre>
          </div>
        `,
      }),
    }
  )

  if (!response.ok) {
    throw new Error(
      await getApiError(response, 'Resend')
    )
  }

  return response.json()
}

/**
 * Build automation input
 */

function buildUserMessage(inputs) {
  if (!inputs || typeof inputs !== 'object') {
    return 'Scheduled run'
  }

  return Object.entries(inputs)
    .filter(([, value]) =>
      value !== null &&
      value !== undefined &&
      value !== ''
    )
    .map(([key, value]) => {
      const formatted = Array.isArray(value)
        ? value.join(', ')
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value)

      return `${key}: ${formatted}`
    })
    .join('\n\n') || 'Scheduled run'
}

/**
 * Calculate next automation execution
 */

function getNextRun(schedule, from = Date.now()) {
  const intervals = {
    hourly: 60 * 60 * 1000,
    daily: 24 * 60 * 60 * 1000,
    weekly: 7 * 24 * 60 * 60 * 1000,
  }

  const interval = intervals[schedule]

  if (!interval) {
    throw new Error(`Unsupported schedule: ${schedule}`)
  }

  return new Date(from + interval).toISOString()
}

/**
 * Main Vercel Cron Handler
 */

export default async function handler(req, res) {
  const startTime = Date.now()

  // Only allow GET requests
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
    })
  }

  // Mandatory cron authentication
  const cronSecret = process.env.CRON_SECRET
  const authHeader = req.headers.authorization

  if (!cronSecret) {
    console.error('CRON_SECRET is not configured')

    return res.status(500).json({
      success: false,
      error: 'Cron authentication is not configured',
    })
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
    })
  }

  // Supabase configuration
  const supabaseUrl = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({
      success: false,
      error: 'Supabase configuration missing',
    })
  }

  const results = []

  try {
    const { createClient } = await import('@supabase/supabase-js')

    const supabase = createClient(
      supabaseUrl,
      serviceKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    )

    const now = new Date().toISOString()

    // Fetch due automations
    const { data: automations, error: fetchError } =
      await supabase
        .from('automations')
        .select('*')
        .eq('enabled', true)
        .lte('next_run_at', now)
        .order('next_run_at', { ascending: true })
        .limit(MAX_AUTOMATIONS)

    if (fetchError) {
      throw fetchError
    }

    if (!automations?.length) {
      return res.status(200).json({
        success: true,
        message: 'No automations currently due',
        processedCount: 0,
        duration: Date.now() - startTime,
      })
    }

    // Execute automations sequentially
    for (const automation of automations) {
      const autoStart = Date.now()

      const runId = crypto.randomUUID()

      let status = 'success'
      let output = ''
      let errorMessage = null

      try {
        // Retrieve stored API key
        const { data: secretData, error: secretError } =
          await supabase
            .from('user_secrets')
            .select('encrypted_key')
            .eq('automation_id', automation.id)
            .single()

        if (secretError || !secretData?.encrypted_key) {
          throw new Error('Automation API secret not found')
        }

        /*
         * IMPORTANT:
         * This preserves the legacy Base64 decoding behavior.
         * Base64 is NOT encryption.
         *
         * Replace this with your actual pgsodium decryption
         * RPC/function before using encrypted credentials.
         */
        const apiKey = Buffer.from(
          secretData.encrypted_key,
          'base64'
        ).toString('utf8')

        validateString(apiKey, 'decrypted API key')

        const provider = (
          automation.provider || 'openai'
        ).toLowerCase()

        if (!SUPPORTED_CRON_PROVIDERS.includes(provider)) {
          throw new Error(`Unsupported provider: ${provider}`)
        }

        const userMessage = buildUserMessage(
          automation.inputs
        )

        // Execute AI request
        output = await executeAIRequest({
          provider,
          apiKey,
          model: automation.model,
          systemPrompt: automation.system_prompt,
          userMessage,
        })

        // Send notification
        if (
          automation.email_notification &&
          automation.notification_email &&
          process.env.RESEND_API_KEY
        ) {
          await sendCronEmailNotification(
            process.env.RESEND_API_KEY,
            {
              to: automation.notification_email,
              name: automation.name,
              output,
            }
          )
        }

      } catch (error) {
        status = 'failed'
        errorMessage = getErrorMessage(error)

        console.error(
          `Automation ${automation.id} failed:`,
          errorMessage
        )
      }

      const completedAt = new Date()
      const duration = Date.now() - autoStart

      // Save execution history
      const { error: logError } = await supabase
        .from('automation_runs')
        .insert({
          id: runId,
          automation_id: automation.id,
          automation_name: automation.name,
          agent_name: automation.agent_name,
          status,
          duration,
          output,
          error: errorMessage,
          started_at: new Date(autoStart).toISOString(),
          completed_at: completedAt.toISOString(),
        })

      if (logError) {
        console.error('Execution logging failed:', logError)
      }

      // Update schedule
      try {
        const nextRunAt = getNextRun(
          automation.schedule,
          completedAt.getTime()
        )

        const { error: updateError } = await supabase
          .from('automations')
          .update({
            last_run_at: completedAt.toISOString(),
            next_run_at: nextRunAt,
          })
          .eq('id', automation.id)

        if (updateError) {
          throw updateError
        }
      } catch (scheduleError) {
        console.error(
          'Schedule update failed:',
          scheduleError
        )
      }

      results.push({
        id: automation.id,
        name: automation.name,
        status,
        duration,
        error: errorMessage,
      })
    }

    return res.status(200).json({
      success: true,
      processedCount: results.length,
      successfulCount: results.filter(
        (item) => item.status === 'success'
      ).length,
      failedCount: results.filter(
        (item) => item.status === 'failed'
      ).length,
      results,
      duration: Date.now() - startTime,
      timestamp: new Date().toISOString(),
    })

  } catch (error) {
    console.error('Cron execution error:', error)

    return res.status(500).json({
      success: false,
      error: getErrorMessage(error),
      duration: Date.now() - startTime,
      timestamp: new Date().toISOString(),
    })
  }
}
