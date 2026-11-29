import { z } from "zod";

const OutputSchema = z.object({
    imageUsable: z.boolean(),
    summary: z.string().min(1),
});

/**
 * JSON schema handed to the vision model. Kept in sync with OutputSchema above.
 * A hand-written schema is used because it is the lowest common denominator
 * across providers (Gemini, OpenAI, ...) and keeps the response small/fast.
 */
export const OutputJsonSchema = {
    type: "object",
    properties: {
        imageUsable: { type: "boolean" },
        summary: { type: "string" },
    },
    required: ["imageUsable", "summary"],
    additionalProperties: false,
} as const;

export default OutputSchema;
