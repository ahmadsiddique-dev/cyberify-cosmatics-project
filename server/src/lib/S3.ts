import {
    GetObjectCommand,
    PutObjectCommand,
    S3Client,
} from "@aws-sdk/client-s3";
import { ServiceUnavailableError } from "./errors.ts";

let cachedClient: S3Client | null = null;

function getBucket(): string {
    const bucket = process.env.R2_BUCKET?.trim();

    if (!bucket) {
        throw new ServiceUnavailableError(
            "R2 storage is not configured. Set R2_BUCKET in server/.env and restart the server."
        );
    }

    return bucket;
}

function getClient(): S3Client {
    if (cachedClient) {
        return cachedClient;
    }

    const endpoint = process.env.CF_ENDPOINT;
    const accessKeyId = process.env.ACCESS_KEY_ID;
    const secretAccessKey = process.env.SECRET_ACCESS_KEY;

    if (!endpoint || !accessKeyId || !secretAccessKey) {
        throw new ServiceUnavailableError(
            "R2 storage is not configured. Set CF_ENDPOINT, ACCESS_KEY_ID, and SECRET_ACCESS_KEY in server/.env."
        );
    }

    cachedClient = new S3Client({
        region: "auto",
        endpoint,
        credentials: {
            accessKeyId,
            secretAccessKey,
        },
    });

    return cachedClient;
}

function imageProxyPath(key: string): string {
    const file = key.split("/").pop();

    if (key.startsWith("profile-images/")) {
        return `/api/v1/auth/profile-images/${file}`;
    }

    return `/api/v1/product/images/${file}`;
}

/**
 * Public URL for an object.
 *
 * Priority:
 * 1. R2_PUBLIC_BASE_URL (bucket's r2.dev URL or a custom domain)
 * 2. The API's own image proxy, built from the incoming request's origin
 * 3. The raw S3 endpoint (usually not public; last-resort fallback)
 */
export function getPublicUrl(key: string, requestBaseUrl?: string): string {
    if (key.startsWith("profile-images/") && requestBaseUrl) {
        return `${requestBaseUrl.replace(/\/+$/, "")}${imageProxyPath(key)}`;
    }

    const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.replace(/\/+$/, "");

    if (publicBaseUrl) {
        return `${publicBaseUrl}/${key}`;
    }

    if (requestBaseUrl) {
        return `${requestBaseUrl.replace(/\/+$/, "")}${imageProxyPath(key)}`;
    }

    const endpoint = process.env.CF_ENDPOINT?.replace(/\/+$/, "");

    if (!endpoint) {
        throw new Error("R2 storage is not configured");
    }

    return `${endpoint}/${getBucket()}/${key}`;
}

export type UploadedImage = {
    key: string;
    url: string;
};

export async function uploadImageToR2(
    key: string,
    body: Buffer,
    contentType = "image/jpeg",
    requestBaseUrl?: string
): Promise<UploadedImage> {
    await getClient().send(
        new PutObjectCommand({
            Bucket: getBucket(),
            Key: key,
            Body: body,
            ContentType: contentType,
        })
    );

    return {
        key,
        url: getPublicUrl(key, requestBaseUrl),
    };
}

export async function getImageFromR2(key: string) {
    const response = await getClient().send(
        new GetObjectCommand({
            Bucket: getBucket(),
            Key: key,
        })
    );

    const bytes = await response.Body?.transformToByteArray();

    if (!bytes) {
        throw new Error("Image not found");
    }

    return {
        body: Buffer.from(bytes),
        contentType: response.ContentType ?? "image/jpeg",
    };
}
