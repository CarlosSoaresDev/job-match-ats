import { google } from "@ai-sdk/google";

export function getGeminiModel(modelName: string, apiKey: string) {
  if (apiKey) {
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = apiKey;
  }
  return google(modelName);
}
