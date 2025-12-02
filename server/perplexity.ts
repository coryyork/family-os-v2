interface PerplexityMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface PerplexityResponse {
  id: string;
  model: string;
  object: string;
  created: number;
  citations: string[];
  choices: {
    index: number;
    finish_reason: string;
    message: {
      role: string;
      content: string;
    };
    delta: {
      role: string;
      content: string;
    };
  }[];
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface PerplexityQueryResult {
  content: string;
  citations: string[];
}

export async function queryPerplexity(
  userPrompt: string,
  attachmentContext?: string,
  conversationHistory: PerplexityMessage[] = []
): Promise<PerplexityQueryResult> {
  const apiKey = process.env.PERPLEXITY_API_KEY;
  
  if (!apiKey) {
    throw new Error('PERPLEXITY_API_KEY is not configured. Please add your Perplexity API key in Secrets.');
  }

  const systemPrompt = attachmentContext 
    ? `You are a helpful AI research assistant. The user has attached files to their task. Use the following context from their attachments to inform your responses when relevant:

--- ATTACHMENT CONTEXT ---
${attachmentContext}
--- END ATTACHMENT CONTEXT ---

When answering questions, consider this context alongside your web research. Be precise and provide citations for facts.`
    : `You are a helpful AI research assistant. Be precise, provide factual answers with citations, and help users research topics effectively.`;

  const messages: PerplexityMessage[] = [
    { role: 'system', content: systemPrompt },
    ...conversationHistory,
    { role: 'user', content: userPrompt }
  ];

  const response = await fetch('https://api.perplexity.ai/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama-3.1-sonar-small-128k-online',
      messages,
      temperature: 0.2,
      top_p: 0.9,
      return_images: false,
      return_related_questions: false,
      stream: false,
      frequency_penalty: 1,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Perplexity API error:', response.status, errorText);
    throw new Error(`Perplexity API error: ${response.status} - ${errorText}`);
  }

  const data: PerplexityResponse = await response.json();
  
  if (!data.choices || data.choices.length === 0) {
    throw new Error('No response from Perplexity API');
  }

  return {
    content: data.choices[0].message.content,
    citations: data.citations || [],
  };
}

export function extractTextFromFiles(files: Array<{ fileName: string; mimeType: string; content?: string }>): string {
  const textParts: string[] = [];
  
  for (const file of files) {
    if (file.content) {
      textParts.push(`File: ${file.fileName}\n${file.content}\n`);
    }
  }
  
  return textParts.join('\n---\n');
}
