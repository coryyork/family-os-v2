// Nano Banana (Gemini 2.5 Flash Image) AI Image Generation Service
// Uses Replit AI Integrations - no API key required, charges billed to credits

import { GoogleGenAI, Modality } from "@google/genai";
import pRetry from "p-retry";

const ai = new GoogleGenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY,
  httpOptions: {
    apiVersion: "",
    baseUrl: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
  },
});

function isRateLimitError(error: any): boolean {
  const errorMsg = error?.message || String(error);
  return (
    errorMsg.includes("429") ||
    errorMsg.includes("RATELIMIT_EXCEEDED") ||
    errorMsg.toLowerCase().includes("quota") ||
    errorMsg.toLowerCase().includes("rate limit")
  );
}

export interface GenerateImageOptions {
  todoTitle: string;
  todoDescription?: string;
  goalTitle?: string;
  goalDescription?: string;
  customPrompt?: string;
}

export async function generateImageForTodo(options: GenerateImageOptions): Promise<{
  imageDataUrl: string;
  prompt: string;
}> {
  const { todoTitle, todoDescription, goalTitle, goalDescription, customPrompt } = options;
  
  // Build the prompt with context
  let prompt = customPrompt || "";
  
  if (!customPrompt) {
    // Auto-generate prompt based on todo and goal context
    const contextParts: string[] = [];
    
    if (todoTitle) {
      contextParts.push(`Task: "${todoTitle}"`);
    }
    if (todoDescription) {
      contextParts.push(`Description: ${todoDescription}`);
    }
    if (goalTitle) {
      contextParts.push(`Related goal: "${goalTitle}"`);
    }
    if (goalDescription) {
      contextParts.push(`Goal context: ${goalDescription}`);
    }
    
    prompt = `Create a professional, inspiring visual representation for the following:
${contextParts.join("\n")}

Generate an image that captures the essence of this task/goal in a clean, modern style. 
The image should be motivational and suitable for a productivity app.
Use vibrant but professional colors.`;
  }
  
  // Generate image with retries for rate limiting
  const response = await pRetry(
    async () => {
      try {
        const result = await ai.models.generateContent({
          model: "gemini-2.5-flash-image",
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: {
            responseModalities: [Modality.TEXT, Modality.IMAGE],
          },
        });

        const candidate = result.candidates?.[0];
        const imagePart = candidate?.content?.parts?.find((part: any) => part.inlineData);

        if (!imagePart?.inlineData?.data) {
          throw new Error("No image data in response");
        }

        const mimeType = imagePart.inlineData.mimeType || "image/png";
        const imageDataUrl = `data:${mimeType};base64,${imagePart.inlineData.data}`;
        
        return { imageDataUrl, prompt };
      } catch (error: any) {
        if (isRateLimitError(error)) {
          throw error; // Rethrow to trigger retry
        }
        throw new pRetry.AbortError(error);
      }
    },
    {
      retries: 5,
      minTimeout: 2000,
      maxTimeout: 30000,
      factor: 2,
    }
  );

  return response;
}

export async function generateImageFromPrompt(prompt: string): Promise<string> {
  const response = await pRetry(
    async () => {
      try {
        const result = await ai.models.generateContent({
          model: "gemini-2.5-flash-image",
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: {
            responseModalities: [Modality.TEXT, Modality.IMAGE],
          },
        });

        const candidate = result.candidates?.[0];
        const imagePart = candidate?.content?.parts?.find((part: any) => part.inlineData);

        if (!imagePart?.inlineData?.data) {
          throw new Error("No image data in response");
        }

        const mimeType = imagePart.inlineData.mimeType || "image/png";
        return `data:${mimeType};base64,${imagePart.inlineData.data}`;
      } catch (error: any) {
        if (isRateLimitError(error)) {
          throw error;
        }
        throw new pRetry.AbortError(error);
      }
    },
    {
      retries: 5,
      minTimeout: 2000,
      maxTimeout: 30000,
      factor: 2,
    }
  );

  return response;
}
