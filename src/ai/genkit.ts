import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';

// Only enable the Google AI plugin when credentials are present to avoid
// accidental calls when quota/billing isn't configured.
const plugins: any[] = [];
const hasGoogleCreds = !!(
  process.env.GOOGLE_API_KEY ||
  process.env.GOOGLE_APPLICATION_CREDENTIALS ||
  process.env.GOOGLE_API_CREDENTIALS
);
if (hasGoogleCreds) plugins.push(googleAI());

const selectedModel = process.env.AI_MODEL ?? (hasGoogleCreds ? 'googleai/gemini-flash-lite-latest' : undefined);

// Only include the model property if one is selected. If no model is configured,
// Genkit will operate without attempting to resolve a provider-specific model
// which avoids NOT_FOUND errors when the Google plugin isn't enabled.
export const ai = genkit({
  plugins,
  ...(selectedModel ? { model: selectedModel } : {}),
});
