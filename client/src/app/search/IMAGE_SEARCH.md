# Image Search Route

The image search endpoint is:

```text
POST /product/skincare
```

It requires authentication and expects `multipart/form-data` with one file in the
`searchImage` field.

## Request and response flow

```mermaid
flowchart TD
    A[Authenticated client] -->|POST multipart/form-data| B[POST /product/skincare]
    B --> C[Multer validates image and 10 MB limit]
    C --> D[Sharp rotates and resizes image]
    D --> E[Create SHA-256 image hash]
    D --> F[Upload optimized JPEG to R2]
    E --> G[Check search history for the same hash]
    G -->|Cached summary| H[Reuse image summary]
    G -->|No cache| I[Vision model analyzes skin area]
    H --> J[Create 1536-dimension text embedding]
    I --> J
    F --> K[Get public image URL]
    J --> L[Compare embedding with product embeddings]
    L --> M[Return three nearest cosine matches]
    K --> N[Save search image, summary, and result IDs]
    M --> N
    N --> O[Return searchId, imageUrl, summary, and products]
```

## How matching works

The route does not compare pixels directly. Instead:

1. The uploaded image is normalized to a JPEG no wider than 768 pixels.
2. A vision model creates a short, search-optimized summary of the visible skin
   area, skin type, concerns, and potentially helpful ingredients.
3. The summary is converted to a 1536-dimensional embedding with the same
   embedding model used for product descriptions.
4. PostgreSQL compares the summary embedding against stored product embeddings
   using cosine distance.
5. The three closest products are returned, ordered by ascending distance.

The similarity value is calculated as `1 - cosine distance`.

## Search history

These authenticated endpoints manage the current user's saved searches:

```text
GET    /product/searches
DELETE /product/searches/:id
DELETE /product/searches
```

Delete operations are soft deletes: they set `isDeleted` to `true` and retain
the search record. Deleted searches no longer appear in history or contribute
to personalized product recommendations.

## Example request

```bash
curl --request POST \
  --url "$API_URL/product/skincare" \
  --header "Authorization: Bearer $ACCESS_TOKEN" \
  --form "searchImage=@./skin-photo.jpg"
```

## Example success response

```json
{
  "searchId": 42,
  "imageUrl": "https://example.com/product/images/<sha256>.jpg",
  "summary": "Facial cheeks and forehead with oily skin, visible blackheads and uneven texture; helpful ingredients include BHA and niacinamide.",
  "products": [
    {
      "id": 12,
      "title": "BHA Clarifying Serum",
      "slug": "bha-clarifying-serum",
      "brand": "Example Beauty",
      "price": "2490",
      "currency": "PKR",
      "featureImage": "https://example.com/products/serum.jpg",
      "similarity": 0.8312
    }
  ]
}
```

## Validation and error responses

| Condition | Status | Response |
| --- | --- | --- |
| Missing authentication | `401` | Authentication required |
| Missing `searchImage` file | `400` | A `searchImage` image file is required |
| Invalid or unreadable image | `400` | The image could not be read |
| File larger than 10 MB | `413` | Image must be 10MB or smaller |
| Non-image upload | `400` | Only image files are allowed |
| Image is not usable | `422` | Upload a clear, well-lit photo of the skin area |
| Internal or AI failure | `500` | Try the search again in a moment |

## Current integration status

The Express route, image processing, vision analysis, embedding, vector search,
and search-history storage are implemented in:

- `server/src/router/product.routes.ts`
- `server/src/controller/product.controller.ts`
- `server/src/lib/ai.ts`
- `server/src/lib/similartySearch.ts`
- `server/src/lib/createImageBuffer.ts`
- `server/src/schemas/search.schema.ts`

The frontend file `client/src/app/_components/ImageSearch.tsx` uploads images,
displays up to three matches, and provides access to saved search history.
