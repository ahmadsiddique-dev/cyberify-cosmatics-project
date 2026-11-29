import "dotenv/config";

import type { z } from "zod";

import { BadGatewayError } from "./errors.ts";
import OutputSchema, { OutputJsonSchema } from "./structureOutput.ts";

const GATEWAY_URL = "https://ai-gateway.vercel.sh/v1";

const VISION_MODEL = process.env.VISION_MODEL ?? "openai/gpt-4.1-nano";
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL ?? "cohere/embed-v5.0-fast";

export const EMBEDDING_DIMENSIONS = 1536;

export type ImageAnalysis = z.infer<typeof OutputSchema>;

const VISION_PROMPT = `You are helping a skincare shopper find products from a photo.

Look at the skin/body area in the image and write ONE search-optimized paragraph
of at most 60 words. Cover, in this order:
1. body area (face, cheeks, forehead, nose, under-eyes, chest, back, hands, etc.)
2. skin type (oily, dry, combination, normal, sensitive)
3. visible concerns (acne, blackheads, redness, irritation, dark spots, dryness, texture, ...)
4. the kind of active ingredients that would help (BHA, benzoyl peroxide, vitamin C, retinoids, ceramides, niacinamide, ...)

Do not diagnose or give medical advice. If the image is not a skin/body part, or
is too blurry/dark to analyze, set imageUsable to false and put a short reason in
summary.`;

function getApiKey(): string {
    const apiKey = process.env.AI_GATEWAY_API_KEY;

    if (!apiKey) {
        throw new Error("AI_GATEWAY_API_KEY is not configured");
    }

    return apiKey;
}

async function postJson(
    path: string,
    body: unknown,
    { timeoutMs = 25_000, attempts = 2 } = {}
): Promise<any> {
    const url = `${GATEWAY_URL}${path}`;
    let lastError: unknown;

    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${getApiKey()}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(timeoutMs),
            });

            if (response.ok) {
                return await response.json();
            }

            const details = (await response.text()).slice(0, 300);
            lastError = new Error(
                `AI gateway request failed (${response.status}): ${details}`
            );

            // 4xx responses (other than rate limits) will not succeed on retry.
            if (response.status !== 429 && response.status < 500) {
                break;
            }
        } catch (error) {
            lastError = error;
        }

        if (attempt < attempts) {
            await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
        }
    }

    if (
        lastError instanceof Error &&
        (lastError.name === "TimeoutError" || lastError.name === "AbortError")
    ) {
        throw lastError;
    }

    throw new BadGatewayError(
        "The AI service is unavailable. Please try again.",
        { code: "AI_GATEWAY_ERROR", cause: lastError }
    );
}

function parseJsonContent(content: string): unknown {
    const cleaned = content
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");

    return JSON.parse(cleaned);
}

/**
 * Sends the (already downscaled) image to a vision model and turns it into a
 * short text description that can be embedded and matched against products.
 */
export async function analyzeImage(image: Buffer): Promise<ImageAnalysis> {
    const data = await postJson("/chat/completions", {
        model: VISION_MODEL,
        temperature: 0,
        max_tokens: 220,
        response_format: {
            type: "json_schema",
            json_schema: {
                name: "skin_analysis",
                strict: true,
                schema: OutputJsonSchema,
            },
        },
        messages: [
            {
                role: "user",
                content: [
                    { type: "text", text: VISION_PROMPT },
                    {
                        type: "image_url",
                        image_url: {
                            url: `data:image/jpeg;base64,${image.toString("base64")}`,
                        },
                    },
                ],
            },
        ],
    });

    const content = data?.choices?.[0]?.message?.content;

    if (typeof content !== "string" || !content.trim()) {
        throw new BadGatewayError("The AI service returned an empty response", {
            code: "AI_EMPTY_RESPONSE",
        });
    }

    let json: unknown;

    try {
        json = parseJsonContent(content);
    } catch (error) {
        throw new BadGatewayError(
            "The AI service returned an invalid response",
            { code: "AI_INVALID_RESPONSE", cause: error }
        );
    }

    const parsed = OutputSchema.safeParse(json);

    if (!parsed.success) {
        throw new BadGatewayError(
            "The AI service returned an invalid response",
            { code: "AI_INVALID_RESPONSE", cause: parsed.error }
        );
    }

    return parsed.data;
}

/**
 * Embeds text with the same model/dimensions used for the product embeddings,
 * so query vectors live in the same space as the stored product vectors.
 */
export async function embedText(text: string): Promise<number[]> {
    const data = await postJson("/embeddings", {
        model: EMBEDDING_MODEL,
        input: text,
        dimensions: EMBEDDING_DIMENSIONS,
    });

    const embedding = data?.data?.[0]?.embedding;

    if (
        !Array.isArray(embedding) ||
        embedding.length !== EMBEDDING_DIMENSIONS
    ) {
        throw new BadGatewayError(
            "The AI service returned an unexpected embedding",
            { code: "AI_INVALID_EMBEDDING" }
        );
    }

    return embedding as number[];
}
