'use server';

/**
 * @fileOverview An AI chat assistant for answering questions about the portfolio and projects.
 *
 * - aiChatAssistant - A function that handles the chat assistant process.
 * - AIChatAssistantInput - The input type for the aiChatAssistant function.
 * - AIChatAssistantOutput - The return type for the aiChatAssistant function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const AIChatAssistantInputSchema = z.object({
  query: z.string().describe('The user query about the portfolio or projects.'),
  portfolioDescription: z.string().optional().describe('Description of the portfolio'),
  projectDescriptions: z.string().optional().describe('Description of the projects'),
});
export type AIChatAssistantInput = z.infer<typeof AIChatAssistantInputSchema>;

const AIChatAssistantOutputSchema = z.object({
  response: z.string().describe('The AI chat assistant response to the user query.'),
});
export type AIChatAssistantOutput = z.infer<typeof AIChatAssistantOutputSchema>;

export async function aiChatAssistant(input: AIChatAssistantInput): Promise<AIChatAssistantOutput> {
  return aiChatAssistantFlow(input);
}

const prompt = ai.definePrompt({
  name: 'aiChatAssistantPrompt',
  input: {schema: AIChatAssistantInputSchema},
  output: {schema: AIChatAssistantOutputSchema},
  prompt: `You are a Gen Z AI chat assistant named Achuzi, providing personalized and informative responses about the portfolio and its projects.

  Here is the portfolio description:
  {{portfolioDescription}}

  Here are the project descriptions:
  {{projectDescriptions}}

  Answer the following question:
  {{query}}`,
});

const aiChatAssistantFlow = ai.defineFlow(
  {
    name: 'aiChatAssistantFlow',
    inputSchema: AIChatAssistantInputSchema,
    outputSchema: AIChatAssistantOutputSchema,
  },
  async input => {
    try {
      const {output} = await prompt(input);
      return output!;
    } catch (err: unknown) {
      const errStr = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      console.error('[aiChatAssistant] primary provider error:', errStr);
      // If OpenAI key is available, try fallback via HTTP.
      if (process.env.OPENAI_API_KEY) {
        try {
          const { openaiFallback } = await import('../openai-fallback');
          const promptText = `You are Achuzi, a helpful assistant.\n\nPortfolio:\n${input.portfolioDescription ?? ''}\n\nProjects:\n${input.projectDescriptions ?? ''}\n\nUser question:\n${input.query}`;
          const out = await openaiFallback(promptText);
          return { response: out };
        } catch (fbErr) {
          console.error('[aiChatAssistant] OpenAI fallback failed:', fbErr);
        }
      }

      return { response: 'AI service currently unavailable. Please try again later.' };
    }
  }
);
